import { compile, chart, TIER_AT } from './songs.js';
import { hex } from './gfx.js';

const FAR = 7, C = FAR - 1; // w at the far end of the visible track
export const WIN = { perfect: .055, great: .1, good: .155 };
const NOVA_LEN = 10;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

export class Game {
  constructor(audio, gfx, ui, settings) { Object.assign(this, { audio, gfx, ui, settings }); this.sparks = []; this.rings = []; this.souls = []; this.flash = [0, 0, 0, 0]; this.press = [0, 0, 0, 0]; this.down = new Map(); this.active = false; }

  async prepare(song, diff, auto, onProgress) {
    if (this.comp?.song !== song) this.comp = compile(song);
    this.song = song; this.diff = diff; this.auto = auto; this.cols = song.colors.map(hex); this.glow = hex(song.glow);
    await this.audio.loadSong(this.comp, onProgress);
  }
  start() {
    const c = this.comp; for (const n of c.notes) n.st = 0;
    this.tiles = chart(c, this.diff);
    const ms = c.notes.map((n) => n.m); this.lo = Math.min(...ms); this.hi = Math.max(...ms);
    Object.assign(this, { head: 0, score: 0, combo: 0, best: 0, tier: 0, nova: 0, meter: 0, vivid: .3, beatI: 0, kickI: 0, beat: 0, hitPulse: 0, shakeV: 0, early: 0, late: 0, tap: 0 });
    this.count = { perfect: 0, great: 0, good: 0, miss: 0 };
    this.sparks.length = this.rings.length = this.souls.length = 0; this.down.clear(); this.holds = [null, null, null, null]; this.flash.fill(0); this.press.fill(0);
    const first = this.tiles[0].t; this.lead = Math.max(1.2, 3.1 - first);
    this.audio.start(c, this.lead); this.active = true; this.paused = false; this.done = false; this.lastT = -this.lead;
    this.ui.score(0); this.ui.combo(0, 0); this.ui.meter(0, false); this.ui.hint(this.auto ? 'Sit back and listen' : 'Tap the lane when its light reaches the ring');
  }
  time(perf) { return this.audio.now(perf) - this.audio.t0 - this.audio.latency - this.settings.offset / 1000; }
  end(quit) { this.active = false; this.down.clear(); this.audio.stop(quit ? .15 : 0); }

  // ---------------------------------------------------------------- input
  laneAt(x) { const g = this.geom(); return clamp(Math.floor((x - g.cx) / g.lw + 2), 0, 3); }
  pointerDown(id, x, stamp) { this.hitLane(this.laneAt(x), id, stamp); }
  hitLane(l, id, stamp) {
    if (!this.active || this.paused || this.auto) return;
    this.down.set(id, l); this.press[l] = 1;
    // event timestamps undo any main-thread delay between finger and handler
    const now = performance.now(), t = this.time(stamp > 0 && now - stamp < 120 && now >= stamp ? stamp : now);
    this.strike(l, t);
  }
  pointerUp(id) { const l = this.down.get(id); if (l === undefined) return; this.down.delete(id); if (![...this.down.values()].includes(l)) this.letGo(l); }
  letGo(l) {
    const h = this.holds[l]; if (!h) return; this.holds[l] = null; const t = this.time(), left = h.k.t + h.k.dur - t;
    if (left > .16) { this.audio.release(h.h); h.k.st = 3; } else this.finishHold(l, h);
  }
  finishHold(l, h) { h.k.st = 4; this.add(60); this.burst(l, 10, .8); this.ring(l, 1); }
  strike(l, t) {
    let k = null; const W = WIN.good * (this.diff.id === 'easy' ? 1.25 : 1);
    for (let i = this.head; i < this.tiles.length; i++) { const q = this.tiles[i]; if (q.t - t > W) break; if (!q.st && q.lane === l && Math.abs(q.t - t) <= W) { k = q; break; } }
    if (!k) {
      const near = this.tiles.slice(this.head, this.head + 6).some((q) => !q.st && Math.abs(q.t - t) < .3);
      this.audio.fx('thud', near ? .9 : .5, near ? .85 : 1); if (near && this.combo) { this.breakCombo(); } return;
    }
    const d = t - k.t, a = Math.abs(d); this.hit(k, a <= WIN.perfect ? 'perfect' : a <= WIN.great ? 'great' : 'good', d);
  }
  hit(k, grade, d) {
    k.st = 1; k.grade = grade; this.count[grade]++; if (grade !== 'perfect') d < 0 ? this.early++ : this.late++;
    const a = this.audio, t0 = a.t0, vol = grade === 'perfect' ? 1 : grade === 'great' ? .9 : .75, now = a.ctx.currentTime, nova = this.nova > 0;
    // slightly early taps are held back to the exact beat so the tune stays tight
    const hs = k.sounds.map((n, i) => { n.st = 1; const at = t0 + n.t; return a.lead(n, i ? at : Math.min(Math.max(at, now), now + .06), vol, nova); });
    if (k.dur) { this.holds[k.lane] = { k, h: hs[0], tick: 0 }; k.st = 2; }
    this.combo++; this.best = Math.max(this.best, this.combo); this.setTier();
    this.add(grade === 'perfect' ? 100 : grade === 'great' ? 70 : 40);
    if (!nova) { this.meter = Math.min(1, this.meter + (grade === 'perfect' ? 1 : .55) / 44); if (this.meter >= 1) this.goNova(); }
    this.vivid = Math.min(1, this.vivid + .035); this.hitPulse = 1; this.flash[k.lane] = 1;
    this.burst(k.lane, grade === 'perfect' ? 16 : 9, grade === 'perfect' ? 1.15 : .8); this.ring(k.lane, grade === 'perfect' ? 1.25 : .9);
    for (const n of k.sounds) if (!n.soft) this.souls.push({ l: k.lane, n, b: Math.max(n.t, k.t + Math.max(0, d)), c: this.cols[k.lane] });
    this.ui.judge(grade, Math.abs(d) > .03 && grade !== 'perfect' ? (d < 0 ? 'early' : 'late') : ''); this.ui.combo(this.combo, this.tier);
    if (this.settings.haptics && !this.auto && navigator.vibrate) navigator.vibrate(grade === 'perfect' ? 12 : 7);
    if (++this.tap === 4 && !this.auto) this.ui.hint(''); if (this.auto && this.tap === 8) this.ui.hint('');
    if (k.dur && !this.auto && !this.taughtHold) { this.taughtHold = 1; this.ui.hint('Long lights: keep holding', 2200); }
  }
  goNova() { this.nova = NOVA_LEN; this.meter = 1; this.shakeV = 1; this.audio.fx('nova', .8); this.ui.nova(true); for (let l = 0; l < 4; l++) { this.burst(l, 14, 1.6); this.ring(l, 2); } }
  setTier() { let t = 0; while (t < 3 && this.combo >= TIER_AT[t + 1]) t++; if (t !== this.tier) { const up = t > this.tier; this.tier = t; this.audio.desk.tier(t); if (up) { this.shakeV = .4; this.ui.layer(['', 'Hi-hats join', 'Arpeggio joins', 'Full band'][t]); } } }
  add(p) { this.score += p * (this.tier + 1) * (this.nova > 0 ? 2 : 1); this.ui.score(this.score); }
  breakCombo() { this.combo = 0; this.setTier(); this.ui.combo(0, 0); this.vivid = Math.max(.1, this.vivid - .22); }
  miss(k) {
    k.st = -1; this.count.miss++; for (const n of k.sounds) if (!n.soft) n.st = 2;
    this.breakCombo(); if (this.nova <= 0) this.meter = Math.max(0, this.meter - .08); this.audio.desk.slip(); this.ui.judge('miss', '');
  }
  result() {
    const c = this.count, n = this.tiles.length, acc = (c.perfect + c.great * .75 + c.good * .45) / n;
    return { score: this.score, acc, best: this.best, count: c, full: !c.miss && this.best >= n, rank: acc >= .95 ? 'S' : acc >= .87 ? 'A' : acc >= .74 ? 'B' : acc >= .55 ? 'C' : 'D', early: this.early, late: this.late, total: n };
  }

  // ---------------------------------------------------------------- simulation
  step(dt) {
    const t = this.lastT = this.time(), T = this.tiles, W = WIN.good * (this.diff.id === 'easy' ? 1.25 : 1);
    for (let i = this.head; i < T.length && T[i].t - t < .02; i++) {
      const k = T[i]; if (k.st) continue;
      if (this.auto) { if (k.t <= t + .012) { this.press[k.lane] = 1; this.hit(k, 'perfect', 0); } } else if (t - k.t > W) this.miss(k);
    }
    while (this.head < T.length && T[this.head].st && T[this.head].st !== 2 && t > T[this.head].t + W) this.head++;
    for (let l = 0; l < 4; l++) {
      const h = this.holds[l]; if (this.auto ? h : [...this.down.values()].includes(l)) this.press[l] = 1; else this.press[l] *= Math.exp(-dt * 14);
      this.flash[l] *= Math.exp(-dt * 6);
      if (h) { this.flash[l] = Math.max(this.flash[l], .55); h.tick += dt; if (h.tick > .1) { h.tick = 0; this.add(10); this.burst(l, 2, .6); } if (t >= h.k.t + h.k.dur) { this.holds[l] = null; this.finishHold(l, h); } }
    }
    if (this.nova > 0) { this.nova -= dt; this.meter = Math.max(0, this.nova / NOVA_LEN); if (this.nova <= 0) { this.nova = 0; this.meter = 0; this.ui.nova(false); } }
    this.ui.meter(this.meter, this.nova > 0);
    const B = this.comp.bars, M = this.song.meter;
    while (this.beatI < B.length - 1 && B[this.beatI + 1].t <= t) this.beatI++;
    const bar = B[this.beatI]; this.beatPos = (t - bar.t) / bar.spb; this.barPos = this.beatI + clamp(this.beatPos / M, 0, 1);
    const K = this.comp.kicks; while (this.kickI < K.length && K[this.kickI] <= t) { this.kickI++; this.beat = 1; }
    this.ui.progress(clamp(t / this.comp.end, 0, 1));
    if (!this.done && t > this.comp.end + .9) { this.done = true; this.ui.finish(this.result()); }
  }

  // ---------------------------------------------------------------- drawing
  geom() {
    const w = this.gfx.w, h = this.gfx.h, vp = h * .36, hy = h * .81, span = Math.min(w, h * .66); // narrow track on wide screens
    return { w, h, cx: w / 2, vp, hy, lw: span * (w < h * .66 ? .245 : .235), H: hy - vp };
  }
  pt(g, x, z, lift = 0) { const w = 1 + z * C; return [g.cx + x * g.lw / w, g.vp + (g.H - lift) / w, Math.max(.02, w)]; }
  burst(l, n, p) {
    const g = this.geom(), s = g.lw / 95; if (this.settings.calm) n >>= 1;
    for (let i = 0; i < n && this.sparks.length < 420; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.5, v = (140 + Math.random() * 420) * p * s; this.sparks.push({ x: g.cx + (l - 1.5) * g.lw + (Math.random() - .5) * g.lw * .6, y: g.hy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (3 + Math.random() * 8) * s, l: .35 + Math.random() * .5, a: 0, c: Math.random() < .25 ? [1, 1, 1] : this.cols[l], star: Math.random() < .3 }); }
  }
  ring(l, p) { this.rings.push({ l, a: 0, p }); }
  star(g, n, t) { // where this melody note lives in the sky
    const x = g.cx + g.w * .1 + (n.t - t) * Math.min(g.w, g.h * .7) * .13, u = (n.m - this.lo) / Math.max(1, this.hi - this.lo); return [x, lerp(g.vp * .86, g.h * .135, u) + Math.sin(n.t * 3 + t * .8) * 3];
  }
  laneCol(l) { if (this.nova <= 0) return this.cols[l]; const h = this.lastT * .5 + l * .16, k = clamp(this.nova * 2, 0, 1); return this.cols[l].map((c, i) => lerp(c, .55 + .45 * Math.cos(6.283 * (h + i / 3)), k * .8)); }

  draw(dt, time) {
    const G = this.gfx, g = this.geom(), t = this.lastT, speed = this.diff.speed / this.settings.speed, white = [1, 1, 1], nova = this.nova > 0 ? clamp(this.nova * 1.5, 0, 1) : 0;
    const Z = (q) => (q - t) / speed;
    // sky: the melody as a constellation
    const N = this.comp.notes; let prev = null;
    for (let i = this.skyI || 0; i < N.length; i++) {
      const n = N[i]; const [x, y] = this.star(g, n, t); if (x < -80) { prev = null; continue; } if (x > g.w + 60) break;
      const near = clamp(1 - Math.abs(x - g.cx) / (g.w * .62), 0, 1), lit = n.st === 1 && n.t <= t + .02;
      if (lit) {
        const age = t - n.t, pop = Math.exp(-age * 5), s = (7 + n.w * 1.6) * (g.lw / 95) * (1 + pop * 1.1), c = this.cols[clamp(Math.floor((n.m - this.lo) / (this.hi - this.lo + .1) * 4), 0, 3)], f = clamp((x + 60) / (g.w * .3), 0, 1);
        if (prev && n.t - prev.n.t < 2.4) G.line(prev.x, prev.y, x, y, 5, c, .85 * f);
        G.sprite(x, y, s * 3.4, s * 3.4, c, (.3 + pop * .35) * f, 0); G.sprite(x, y, s * 2.4, s * 2.4, c, f * (.85 + .15 * Math.sin(time * 6 + i)), 5); prev = { x, y, n };
      } else { prev = null; const r = n.st === 2 ? 2 : 2.6; G.sprite(x, y, r * 2, r * 2, white, (n.st === 2 ? .18 : .5) * near, 0); }
    }
    // highway
    const far = 40, a = this.pt(g, -2, far), b = this.pt(g, 2, far), zc = -.75 / C, c = this.pt(g, -2, zc), d = this.pt(g, 2, zc);
    G.quad(a, b, c, d, 0, 1 + far * C, 4, 1 + zc * C, this.glow, 1, 7, 0, this.beat, 0);
    // beat lines
    const B = this.comp.bars, M = this.song.meter;
    for (let bi = Math.max(0, this.beatI - 1); bi < B.length; bi++) { const z0 = Z(B[bi].t); if (z0 > 1.6) break; for (let q = 0; q < M; q++) { const z = Z(B[bi].t + q * B[bi].spb); if (z < -.012 || z > 1.6) continue; const f = clamp(1.6 - z, 0, 1) * (q ? .1 : .34), th = .004; G.quad(this.pt(g, -2, z + th), this.pt(g, 2, z + th), this.pt(g, -2, z - th), this.pt(g, 2, z - th), -1, -1, 1, 1, this.glow, f, 9, 0, 0, 1); } }
    // lane beams
    for (let l = 0; l < 4; l++) { const f = Math.max(this.flash[l], this.press[l] * .35); if (f > .02) { const x = l - 2; G.quad(this.pt(g, x, .95), this.pt(g, x + 1, .95), this.pt(g, x, 0), this.pt(g, x + 1, 0), -1, 1, 1, 0, this.laneCol(l), f * .75, 4, 0, 0, 1); } }
    // receptors
    const dz = .30 * g.lw / g.H / C, rz = dz * 1.12;
    for (let l = 0; l < 4; l++) { const x = l - 1.5, pr = this.press[l], k = .46 - pr * .03, col = this.laneCol(l); G.quad(this.pt(g, x - k, rz), this.pt(g, x + k, rz), this.pt(g, x - k, -rz), this.pt(g, x + k, -rz), -1, -1, 1, 1, col, .75 + .25 * this.beat, 8, 1.6, Math.max(pr * .8, this.beat * .22), .3); }
    // tiles, far to near
    const T = this.tiles; let last = this.head; while (last < T.length && Z(T[last].t) < 1.35) last++;
    for (let i = last - 1; i >= Math.max(0, this.head - 8); i--) {
      const k = T[i], col = this.laneCol(k.lane), x = k.lane - 1.5; if (k.st === 1 || k.st === 4) continue;
      const z = k.st === 2 ? 0 : Z(k.t), fade = clamp((1.35 - z) * 3.2, 0, 1) * (k.st === -1 ? .22 : k.st === 3 ? .25 : 1); if (z < -.13 && !k.dur) continue;
      if (k.dur) { const z1 = Math.min(1.35, Z(k.t + k.dur)); if (z1 < -.1) continue; const z0 = Math.max(-.12, z), hw = .27; if (z1 > z0) G.quad(this.pt(g, x - hw, z1), this.pt(g, x + hw, z1), this.pt(g, x - hw, z0), this.pt(g, x + hw, z0), -1, z1 * 3, 1, z0 * 3, col, fade * .95, 3, k.st === 2 ? 1 : 0, 0, .35); }
      if (k.st === 2 || k.st === 3) continue;
      const hw = .445; G.quad(this.pt(g, x - .85, z + dz * 2.6), this.pt(g, x + .85, z + dz * 2.6), this.pt(g, x - .85, z - dz * 2.4), this.pt(g, x + .85, z - dz * 2.4), -1, -1, 1, 1, col, fade * .6, 0, 0, 0, 1);
      const P = (lift) => [this.pt(g, x - hw, z + dz, lift), this.pt(g, x + hw, z + dz, lift), this.pt(g, x - hw, z - dz, lift), this.pt(g, x + hw, z - dz, lift)];
      G.quad(...P(0), -1, -1, 1, 1, col.map((q) => q * .32), fade, 1, 1.6, 0, 0); G.quad(...P(g.lw * .09), -1, -1, 1, 1, col, fade, 1, 1.6, 0, 0);
      if (k.twin) { const o = T[i + 1]; if (o?.twin && o.t === k.t) { const xa = Math.min(k.lane, o.lane) - 1.5 + .4, xb = Math.max(k.lane, o.lane) - 1.5 - .4; if (xb > xa) { const p0 = this.pt(g, xa, z, g.lw * .06), p1 = this.pt(g, xb, z, g.lw * .06); G.line(p0[0], p0[1], p1[0], p1[1], 9 / p0[2], white, fade * .8); } } }
    }
    // shock rings, lying on the track
    this.rings = this.rings.filter((r) => { r.a += dt * 2.6; if (r.a >= 1) return false; const s = (.4 + r.a * .62) * r.p, x = r.l - 1.5, h = s * g.lw / g.H / C * .62; const w = Math.max(-.7 / C, -h); G.quad(this.pt(g, x - s, h), this.pt(g, x + s, h), this.pt(g, x - s, w), this.pt(g, x + s, w), -1, -1, 1, 1, this.cols[r.l], (1 - r.a) ** 1.5, 2, .12, 0, 1); return true; });
    for (let l = 0; l < 4; l++) if (this.flash[l] > .03) { const p = this.pt(g, l - 1.5, 0), f = this.flash[l]; G.sprite(p[0], p[1], g.lw * .95 * (.6 + f * .6), g.lw * .62 * (.6 + f * .6), this.laneCol(l), f, 0); G.sprite(p[0], p[1], g.lw * f, g.lw * .5 * f, white, f * .75, 5); }
    // souls: each hit note flies up and becomes a star
    this.souls = this.souls.filter((s) => { const q = (t - s.b) / .3; if (q >= 1) return false; if (q < 0) return true; const p = this.pt(g, s.l - 1.5, 0), e = this.star(g, s.n, t), u = q * q * (3 - 2 * q); for (let j = 0; j < 4; j++) { const uu = Math.max(0, u - j * .05), x = lerp(p[0], e[0], uu) + Math.sin(uu * 3.14) * (s.l - 1.5) * g.lw * .35, y = lerp(p[1], e[1], uu); G.sprite(x, y, 20 - j * 4, 20 - j * 4, s.c, (.8 - j * .2) * (1 - u * .5), j ? 0 : 5); } return true; });
    this.sparks = this.sparks.filter((p) => { p.a += dt; if (p.a >= p.l) return false; p.vy += 900 * dt * (g.lw / 95); p.vx *= 1 - dt * 1.5; p.x += p.vx * dt; p.y += p.vy * dt; const q = 1 - p.a / p.l; G.sprite(p.x, p.y, p.r * (p.star ? 1.9 : 1.2) * q, p.r * (p.star ? 1.9 : 1.2) * q, p.c, q, p.star ? 5 : 0); return true; });
    this.beat *= Math.exp(-dt * 7); this.hitPulse *= Math.exp(-dt * 5); this.shakeV *= Math.exp(-dt * 5);
    const sh = this.shakeV * .009; this.vivid += ((.35 + .22 * this.tier) - this.vivid) * dt * .25;
    return { a: this.song.id, play: 1, vp: .36, beat: this.beat, energy: this.hitPulse * .6 + nova * .5, vivid: clamp(this.vivid + this.hitPulse * .04, 0, 1.1), nova, hit: this.hitPulse, ab: .003 * this.shakeV + .0035 * nova, shake: [Math.sin(time * 71) * sh, Math.cos(time * 83) * sh], glow: this.glow };
  }
}
