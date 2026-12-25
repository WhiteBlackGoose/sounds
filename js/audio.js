import { quant, isDrum } from './synth.js';

const keyOf = (j) => `${j.i}|${j.m || 0}|${j.d || 0}|${j.kit || ''}`;
export const eventJob = (e, kit) => (isDrum(e.i) ? { i: e.i, d: e.i === 'riser' ? quant(e.d) : 0, kit } : { i: e.i, m: e.m, d: quant(e.d) });
export const noteJob = (n) => ({ i: n.lead, m: n.m, d: quant(n.d) });

// Runs synth.js in a small worker pool
class Pool {
  constructor() {
    this.seq = 0; this.wait = new Map();
    const n = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    this.w = Array.from({ length: n }, () => {
      const w = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => { const p = this.wait.get(data.id); this.wait.delete(data.id); data.error ? p.no(new Error(data.error)) : p.ok(data.ch); };
      w.onerror = (e) => { for (const p of this.wait.values()) p.no(new Error(e.message || 'synth worker failed')); this.wait.clear(); };
      return w;
    });
  }
  run(job, sr) { return new Promise((ok, no) => { const id = this.seq++; this.wait.set(id, { ok, no }); this.w[id % this.w.length].postMessage({ id, job, sr }); }); }
}

// The mixing desk. Works on live and offline contexts alike.
const MIX = { lead: .68, drum: .6, bass: .46, pad: .34, arp: .42, stab: .4 };
const LEVEL = .5;
export class Desk {
  constructor(ctx, ir) {
    this.ctx = ctx;
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12; lim.connect(ctx.destination);
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -12; glue.knee.value = 12; glue.ratio.value = 2; glue.attack.value = .012; glue.release.value = .18;
    const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 4800; air.gain.value = 4; air.connect(glue);
    this.master = g(LEVEL, air); glue.connect(lim);
    this.verb = ctx.createConvolver(); this.verb.normalize = true; this.verb.buffer = ir; const wet = g(1.1, this.master); this.verb.connect(wet);
    // echo for the lead
    this.echo = ctx.createDelay(1.5); const fb = g(.34), tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3600;
    this.echo.connect(tone); tone.connect(fb); fb.connect(this.echo); const eo = g(.8, this.master); tone.connect(eo); eo.connect(this.verb);
    // everything except the lead goes through the "muffle" filter, closed briefly on a miss
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 19000; this.muffle.Q.value = .5; this.band = g(1, this.master); this.muffle.connect(this.band);
    this.pump = g(1, this.muffle);
    this.bus = { lead: g(MIX.lead, this.master), drum: g(MIX.drum, this.muffle), bass: g(MIX.bass, this.pump), pad: g(MIX.pad, this.pump), arp: g(MIX.arp, this.pump), stab: g(MIX.stab, this.pump), ui: g(.6, this.master) };
    this.hats = g(1, this.bus.drum);
    this.gate = { arp: g(1, this.bus.arp), stab: g(1, this.bus.stab) };
    const send = (n, v) => { const s = g(v, this.verb); n.connect(s); };
    send(this.bus.lead, .3); send(this.bus.pad, .35); send(this.bus.arp, .4); send(this.bus.stab, .25); send(this.bus.drum, .035); send(this.bus.ui, .3);
    const es = g(.24, this.echo); this.bus.lead.connect(es); const ea = g(.2, this.echo); this.bus.arp.connect(ea);
  }
  play(buf, bus, when, vol, { pan = 0, rate = 1, offset = 0, loop = false } = {}) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buf; s.loop = loop; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); } else g.connect(bus);
    s.start(when, offset); return { s, g };
  }
  duck(when) { const p = this.pump.gain; p.setValueAtTime(.38, when); p.linearRampToValueAtTime(1, when + .24); }
  setTempo(spb) { this.echo.delayTime.setTargetAtTime(Math.min(1.4, spb * .75), this.ctx.currentTime, .02); }
  tier(t) {
    const n = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, n, .12);
    set(this.hats.gain, t >= 1 ? 1 : .18); set(this.gate.stab.gain, t >= 1 ? 1 : 0); set(this.gate.arp.gain, t >= 2 ? (t >= 3 ? 1.25 : 1) : 0);
  }
  event(e, buf, when) {
    const bus = e.bus === 'drum' ? (e.tier ? this.hats : this.bus.drum) : this.gate[e.bus] || this.bus[e.bus];
    const r = this.play(buf, bus, when, e.v, { pan: e.pan });
    if (e.i === 'kick') this.duck(when);
    return r;
  }
  note(n, buf, when, vol = 1) { return this.play(buf, this.bus.lead, when, vol * (n.soft ? .5 : .78 + n.w * .055) * n.g, { pan: Math.max(-.35, Math.min(.35, (n.m - 78) / 40)) }); }
  slip() { // the band goes underwater for a moment
    const f = this.muffle.frequency, n = this.ctx.currentTime; f.cancelScheduledValues(n); f.setTargetAtTime(620, n, .012); f.setTargetAtTime(19000, n + .2, .11);
  }
}

export class AudioEngine {
  constructor() { this.cache = new Map(); this.ready = false; this.live = new Set(); this.playing = null; }
  // must be called from a user gesture
  unlock() {
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.pool = new Pool();
      this.booting = this.pool.run({ impulse: 1 }, this.ctx.sampleRate).then(async (ir) => {
        this.desk = new Desk(this.ctx, this.toBuffer(ir));
        await this.load([{ i: 'thud' }, { i: 'tick' }, { i: 'nova' }, { i: 'whoosh' }]); this.ready = true;
      });
    }
    if (this.ctx.state !== 'running' && !this.held) this.ctx.resume().catch(() => {});
    return this.booting;
  }
  toBuffer(ch) { const b = this.ctx.createBuffer(ch.length, ch[0].length, this.ctx.sampleRate); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; }
  async load(jobs, onProgress = () => {}) {
    const need = new Map(); for (const j of jobs) { const k = keyOf(j); if (!this.cache.has(k)) need.set(k, j); }
    let done = 0; onProgress(need.size ? 0 : 1);
    await Promise.all([...need].map(async ([k, j]) => { const ch = await this.pool.run(j, this.ctx.sampleRate); this.cache.set(k, this.toBuffer(ch)); onProgress(++done / need.size); }));
  }
  get(j) { return this.cache.get(keyOf(j)); }
  async loadSong(comp, onProgress) {
    const kit = comp.song.kit, jobs = [];
    for (const e of comp.events) { jobs.push(e.job = eventJob(e, kit)); }
    for (const n of comp.notes) { jobs.push(n.job = noteJob(n)); jobs.push(noteJob({ ...n, m: n.harm })); }
    for (const n of comp.counter) jobs.push(noteJob(n));
    for (const s of comp.solos) for (const m of s.pool) jobs.push({ i: s.lead, m, d: .3 });
    if (comp.song.rain) jobs.push({ i: 'rain' });
    const keep = new Set([...jobs, { i: 'thud' }, { i: 'tick' }, { i: 'nova' }, { i: 'whoosh' }].map(keyOf));
    for (const k of this.cache.keys()) if (!keep.has(k)) this.cache.delete(k); // phones have little memory
    await this.load(jobs, onProgress);
  }
  get latency() { const c = this.ctx; return c.outputLatency || c.baseLatency || 0; }
  start(comp, delay) {
    this.stop(); const c = this.ctx;
    this.comp = comp; this.t0 = c.currentTime + delay; this.ei = 0; this.bi = 0; this.playing = true;
    this.desk.tier(0); this.desk.setTempo(comp.bars[0].spb);
    const b = this.desk.master.gain; b.cancelScheduledValues(c.currentTime); b.setValueAtTime(LEVEL, c.currentTime); this.desk.band.gain.value = comp.song.band || 1;
    if (comp.song.rain) this.keep(this.desk.play(this.get({ i: 'rain' }), this.desk.bus.pad, c.currentTime, .35, { loop: true }));
    this.clock0 = null; this.timer = setInterval(() => this.pumpEvents(), 50); this.pumpEvents();
  }
  keep(h) { this.live.add(h); h.s.onended = () => { this.live.delete(h); h.g.disconnect(); }; return h; }
  pumpEvents() {
    if (!this.playing || this.ctx.state !== 'running') return;
    const c = this.ctx, until = c.currentTime + .28, { events, bars } = this.comp;
    while (this.ei < events.length && this.t0 + events[this.ei].t < until) {
      const e = events[this.ei++], at = this.t0 + e.t; if (at < c.currentTime - .08) continue;
      const b = this.get(e.job); if (b) this.keep(this.desk.event(e, b, Math.max(at, c.currentTime)));
    }
    while (this.bi < bars.length && this.t0 + bars[this.bi].t < until) this.desk.setTempo(bars[this.bi++].spb);
  }
  stop(fade = 0) {
    clearInterval(this.timer); this.playing = null; if (!this.ctx) return;
    const n = this.ctx.currentTime;
    for (const h of this.live) { try { if (fade) { h.g.gain.setTargetAtTime(0, n, fade / 3); h.s.stop(n + fade); } else h.s.stop(); } catch { /* already ended */ } }
    if (!fade) this.live.clear();
  }
  // Smooth playback clock; ctx.currentTime alone moves in coarse steps on many phones
  now(perf = performance.now()) {
    const p = perf / 1000, raw = this.ctx.currentTime;
    if (this.ctx.state !== 'running') { this.clock0 = null; return raw; }
    const live = performance.now() / 1000;
    if (this.clock0 === null || this.clock0 === undefined || Math.abs(raw - live - this.clock0) > .06) this.clock0 = raw - live;
    else this.clock0 += (raw - live - this.clock0) * .03;
    return p + this.clock0;
  }
  lead(n, when, vol, octave) {
    const b = this.get(noteJob(n)); if (!b) return null;
    const t = Math.max(when, this.ctx.currentTime), h = this.keep(this.desk.note(n, b, t, vol));
    if (octave) this.keep(this.desk.play(b, this.desk.bus.lead, t, vol * .22, { rate: 2 }));
    return h;
  }
  // reward for a clean flick: harmony, then sparkle an octave up
  flourish(n) {
    const c = this.ctx.currentTime, b = this.get(noteJob(n)), h = this.get(noteJob({ ...n, m: n.harm })), L = this.desk.bus.lead; this.fx('whoosh', .8);
    if (h) { this.keep(this.desk.play(h, L, c + .02, .45, { pan: -.4 })); this.keep(this.desk.play(h, L, c + .13, .28, { rate: 2, pan: .4 })); }
    if (b) { this.keep(this.desk.play(b, L, c + .075, .32, { rate: 2, pan: .3 })); this.keep(this.desk.play(b, L, c + .19, .16, { rate: 4, pan: -.3 })); }
  }
  fx(i, vol = 1, rate = 1) { const b = this.get({ i }); if (b && this.desk) this.desk.play(b, this.desk.bus.ui, this.ctx.currentTime, vol, { rate }); }
  release(h) { if (h) { const n = this.ctx.currentTime; h.g.gain.setTargetAtTime(0, n, .05); try { h.s.stop(n + .3); } catch { /* ended */ } } }
}
