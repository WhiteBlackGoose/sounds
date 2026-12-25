// All instruments, rendered to PCM by plain math. No samples, no network.
const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
// Zero-delay state variable filter
class SVF {
  constructor() { this.a = 0; this.b = 0; }
  set(fc, q, sr) { const g = Math.tan(Math.PI * Math.min(fc, sr * .45) / sr); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  lp(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.v1 = v1; return v2; }
  hp(x) { const l = this.lp(x); return x - this.k * this.v1 - l; }
  bp(x) { this.lp(x); return this.v1; }
}
function finish(ch, peak, sr) {
  let m = 0; for (const c of ch) for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i]));
  const g = m ? peak / m : 0, f = Math.min(ch[0].length, Math.floor(sr * .012));
  for (const c of ch) { for (let i = 0; i < c.length; i++) c[i] *= g; for (let i = 0; i < f; i++) c[c.length - 1 - i] *= i / f; }
  return ch;
}

// ------------------------------------------------------ subtractive voice
function sub(o, m, d, sr) {
  const rel = o.r, n = Math.floor((d + rel) * sr), L = new Float32Array(n), R = o.mono ? null : new Float32Array(n);
  const f0 = hz(m), osc = [];
  for (const w of o.osc) {
    const v = w.n || 1;
    for (let i = 0; i < v; i++) {
      const s = v > 1 ? i / (v - 1) * 2 - 1 : 0;
      const pan = v > 1 ? s * (o.width ?? .8) * (i % 2 ? 1 : -1) : (w.pan || 0);
      osc.push({ t: w.t, inc: f0 * (w.x || 1) * 2 ** ((s * (w.det || 0) + (w.c || 0)) / 1200) / sr, p: v > 1 ? (rnd() + 1) / 2 : 0, g: (w.g ?? 1) / Math.sqrt(v), gl: Math.cos((pan + 1) * Math.PI / 4) * 1.414, gr: Math.sin((pan + 1) * Math.PI / 4) * 1.414, pw: w.pw || .5 });
    }
  }
  const fl = new SVF(), fr = new SVF(), sus = o.s ?? 0, dn = Math.floor(d * sr);
  let env = 0, eRel = 0;
  const vibA = o.vib || 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (i < dn || !eRel) { env = t < o.a ? t / o.a : sus + (1 - sus) * Math.exp(-(t - o.a) / o.d); if (i >= dn - 1) eRel = env; }
    const amp = i < dn ? env : eRel * Math.exp(-(i - dn) / sr / (rel * .22));
    if (i % 16 === 0) {
      const fe = Math.exp(-t / (o.fd || .2)) * Math.min(1, t / (o.fa || .001));
      const fc = Math.min(18000, (o.fc + o.fe * fe) * (o.key ? (f0 / 440) ** o.key : 1));
      fl.set(fc, o.q || .8, sr); if (R) fr.set(fc, o.q || .8, sr);
    }
    const vib = vibA ? 1 + vibA * Math.min(1, Math.max(0, (t - .18) * 4)) * Math.sin(TAU * 5.4 * t) : 1;
    const bend = o.bend ? 2 ** (o.bend * Math.exp(-t / .025) / 12) : 1;
    let l = 0, r = 0;
    for (let k = 0; k < osc.length; k++) {
      const q = osc[k], inc = q.inc * vib * bend; q.p += inc; if (q.p >= 1) q.p -= 1;
      let x;
      if (q.t === 'saw') x = 2 * q.p - 1 - blep(q.p, inc);
      else if (q.t === 'sq') { let p2 = q.p + 1 - q.pw; if (p2 >= 1) p2 -= 1; x = (q.p < q.pw ? 1 : -1) + blep(q.p, inc) - blep(p2, inc); }
      else if (q.t === 'tri') x = 4 * Math.abs(q.p - .5) - 1;
      else if (q.t === 'noise') x = rnd();
      else x = Math.sin(TAU * q.p);
      l += x * q.g * q.gl; r += x * q.g * q.gr;
    }
    if (o.drive) { l = Math.tanh(l * o.drive); r = Math.tanh(r * o.drive); }
    L[i] = fl.lp(R ? l : (l + r) * .5) * amp; if (R) R[i] = fr.lp(r) * amp;
  }
  return R ? [L, R] : [L];
}

// ------------------------------------------------------ FM / additive bells
function fm(o, m, d, sr) {
  const n = Math.floor((o.ring ? o.len : d + o.r) * sr), L = new Float32Array(n), R = new Float32Array(n), f0 = hz(m);
  const kd = (69 - m) / 40; // low notes ring longer
  for (const c of o.ops) {
    const f = f0 * (c.x || 1), dec = c.d * (1 + Math.max(-.5, kd)), det = 1 + (c.det || 0);
    if (f > sr * .42) continue;
    const pan = c.pan || 0, gl = c.g * Math.cos((pan + 1) * Math.PI / 4) * 1.414, gr = c.g * Math.sin((pan + 1) * Math.PI / 4) * 1.414;
    const wc = TAU * f * det / sr, wm = TAU * f * (c.mx || 1) / sr;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let a = Math.exp(-t / dec) * (1 - Math.exp(-t / (o.a || .001)));
      if (!o.ring && t > d) a *= Math.exp(-(t - d) / (o.r * .25));
      const x = Math.sin(wc * i + (c.i ? c.i * Math.exp(-t / (c.id || .2)) * Math.sin(wm * i) : 0)) * a;
      L[i] += x * gl; R[i] += x * gr;
    }
  }
  if (o.trem) for (let i = 0; i < n; i++) { const s = Math.sin(TAU * 4.6 * i / sr) * o.trem; L[i] *= 1 + s; R[i] *= 1 - s; }
  if (o.click) for (let i = 0; i < sr * .012; i++) { const x = rnd() * Math.exp(-i / sr / .003) * o.click; L[i] += x; R[i] += x; }
  return [L, R];
}
// ------------------------------------------------------ plucked string
function string(o, m, d, sr) {
  const n = Math.floor(o.len * sr), out = new Float32Array(n), f = hz(m), per = sr / f - .5, N = Math.floor(per), fr = per - N;
  const buf = new Float32Array(N + 2); let lp = 0;
  for (let i = 0; i < buf.length; i++) { lp += (rnd() - lp) * o.bright; buf[i] = lp; }
  let p = 0, last = 0; const fb = .001 ** (1 / (f * o.t60)), len = N + 1;
  for (let i = 0; i < n; i++) {
    const a = buf[p], b = buf[(p + 1) % len], x = a * (1 - fr) + b * fr; // fractional delay
    out[i] = x; buf[p] = (x * .5 + last * .5) * fb; last = x; p = (p + 1) % len;
  }
  return out;
}
const mix = (parts) => {
  const n = Math.max(...parts.map((p) => p[0][0].length)), L = new Float32Array(n), R = new Float32Array(n);
  for (const [c, g] of parts) { const l = c[0], r = c[1] || c[0]; for (let i = 0; i < l.length; i++) { L[i] += l[i] * g; R[i] += r[i] * g; } }
  return [L, R];
};
const norm = (c, sr) => finish(c, 1, sr);

const BELL = { ring: 1, len: 2.6, a: .001, ops: [{ x: 1, g: 1, d: .9, i: .9, mx: 3.5, id: .12 }, { x: 2.0, g: .5, d: .6, pan: -.4, det: .0012 }, { x: 2.76, g: .32, d: .42, pan: .5 }, { x: 5.4, g: .2, d: .22, pan: -.5 }, { x: 8.1, g: .08, d: .09, pan: .3 }, { x: .5, g: .25, d: 1.1 }] };
const BOX = { ring: 1, len: 1.4, a: .001, click: .1, ops: [{ x: 1, g: 1, d: .5 }, { x: 3.01, g: .22, d: .2, pan: .4 }, { x: 6.2, g: .12, d: .07, pan: -.4 }] };

const INST = {
  // leads
  sun: (m, d, sr) => mix([
    [norm(sub({ osc: [{ t: 'saw', n: 7, det: 17 }, { t: 'saw', x: 2, n: 3, det: 9, g: .35 }], a: .003, d: .3, s: .42, r: .45, fc: 1500, fe: 7500, fd: .13, q: .9, key: .35 }, m, d, sr), sr), .8],
    [norm(fm({ ring: 1, len: 1, ops: [{ x: 1, g: 1, d: .3 }, { x: 2, g: .5, d: .18 }, { x: 4, g: .2, d: .08 }] }, m, d, sr), sr), .5]]),
  keys: (m, d, sr) => fm({ a: .002, r: .6, trem: .13, click: .07, ops: [{ x: 1, g: 1, d: 1.1, i: 1.35, mx: 1, id: .32 }, { x: 1, g: .5, d: .8, i: .5, mx: 14, id: .035, det: .0015 }, { x: 2, g: .16, d: .5, pan: .4 }, { x: .5, g: .16, d: .9 }] }, m, Math.max(d, .5), sr),
  analog: (m, d, sr) => sub({ osc: [{ t: 'saw', n: 3, det: 11 }, { t: 'sq', pw: .32, g: .6, c: -4 }, { t: 'sq', x: .5, g: .32 }], width: .6, a: .006, d: .35, s: .6, r: .4, fc: 1300, fe: 5200, fd: .24, q: 1.5, key: .4, vib: .0045 }, m, d, sr),
  crystal: (m, d, sr) => { const s = string({ len: 1.8, bright: .75, t60: 2.2 }, m, d, sr); return mix([[norm([s], sr), .75], [norm(fm({ ring: 1, len: 1.8, ops: [{ x: 1, g: 1, d: .55, i: .5, mx: 2, id: .1 }, { x: 2, g: .3, d: .35, pan: -.5 }, { x: 4, g: .16, d: .14, pan: .5 }] }, m, d, sr), sr), .7]]); },
  bell: (m, d, sr) => mix([[norm(fm(BELL, m, d, sr), sr), 1], [norm(fm(BOX, m + 12, d, sr), sr), .22]]),
  super: (m, d, sr) => sub({ osc: [{ t: 'saw', n: 7, det: 24 }, { t: 'saw', x: 2, n: 3, det: 14, g: .5 }, { t: 'sq', x: .5, g: .25 }], a: .003, d: .22, s: .5, r: .28, fc: 3200, fe: 9000, fd: .1, q: .9, key: .2, bend: 1.2, drive: .8 }, m, d, sr),
  candy: (m, d, sr) => mix([
    [norm(sub({ osc: [{ t: 'sq', pw: .25 }, { t: 'sq', pw: .5, c: 7, g: .6 }], mono: 1, a: .002, d: .18, s: .3, r: .25, fc: 1800, fe: 6000, fd: .09, q: 1.1, key: .3, bend: -2 }, m, d, sr), sr), .5],
    [norm(fm({ ...BOX, len: 1.2 }, m, d, sr), sr), .8]]),
  pizz: (m, d, sr) => { const s = string({ len: 1, bright: .4, t60: .7 }, m, d, sr); return mix([[norm([s], sr), .9], [norm(sub({ osc: [{ t: 'saw' }, { t: 'saw', c: 6 }], mono: 1, a: .012, d: .16, s: .12, r: .16, fc: 900, fe: 1400, fd: .1, q: 1.2, key: .5 }, m, d, sr), sr), .6]]); },
  marcato: (m, d, sr) => sub({ osc: [{ t: 'saw', n: 5, det: 15 }, { t: 'saw', x: .5, n: 2, det: 8, g: .6 }], a: .018, d: .2, s: .55, r: .3, fc: 1700, fe: 2600, fa: .02, fd: .16, q: .8, key: .3 }, m, d, sr),
  brass: (m, d, sr) => sub({ osc: [{ t: 'saw', n: 5, det: 13 }, { t: 'saw', x: .5, n: 3, det: 10, g: .9 }, { t: 'sq', x: .5, g: .2 }], a: .01, d: .25, s: .7, r: .28, fc: 1500, fe: 5600, fa: .015, fd: .15, q: 1.1, key: .25, drive: 1.3, bend: -1 }, m, d, sr),
  cowbell: (m, d, sr) => { const s = sub({ osc: [{ t: 'sq' }, { t: 'sq', x: 1.483, g: .55 }, { t: 'sq', x: 2, g: .3 }], mono: 1, a: .001, d: .16, s: .12, r: .22, fc: 2600, fe: 5000, fd: .05, q: 1.3, key: .5, drive: 1.6 }, m, Math.min(d, .5), sr); const f = new SVF(); f.set(hz(m) * .8, .8, sr); for (let i = 0; i < s[0].length; i++) s[0][i] = f.hp(s[0][i]); return s; },
  marimba: (m, d, sr) => fm({ ring: 1, len: 1.3, a: .001, click: .12, ops: [{ x: 1, g: 1, d: .42, i: .5, mx: 4, id: .03 }, { x: 3.93, g: .32, d: .1, pan: .4 }, { x: 9.2, g: .14, d: .035, pan: -.4 }, { x: 2, g: .2, d: .25, det: .002 }] }, m, d, sr),
  vox: (m, d, sr) => { // chopped "ah": saws through moving vowel formants
    const s = sub({ osc: [{ t: 'saw', n: 3, det: 9 }, { t: 'sq', pw: .3, g: .35 }], width: .5, a: .012, d: .4, s: .7, r: .26, fc: 5200, fe: 2500, fd: .1, q: .7, key: .15, vib: .005, bend: -1.6 }, m, d, sr);
    for (const c of s) { const F = [new SVF(), new SVF(), new SVF()]; for (let i = 0; i < c.length; i++) { if (i % 32 === 0) { const u = Math.min(1, i / sr / .09); F[0].set(420 + 430 * u, 5, sr); F[1].set(2100 - 850 * u, 6, sr); F[2].set(2900, 7, sr); } const x = c[i]; c[i] = x * .22 + F[0].bp(x) + F[1].bp(x) * .8 + F[2].bp(x) * .45; } }
    return s; },
  clav: (m, d, sr) => sub({ osc: [{ t: 'sq', pw: .18 }, { t: 'saw', g: .5, c: 5 }], a: .001, d: .09, s: 0, r: .14, fc: 900, fe: 4200, fd: .05, q: 2.4, key: .3 }, m, d, sr),
  // band
  b808: (m, d, sr) => sub({ mono: 1, osc: [{ t: 'sin' }, { t: 'tri', g: .22 }], a: .003, d: .7, s: .35, r: .16, fc: 1600, fe: 900, fd: .06, drive: 2.6, bend: 7 }, m, d, sr),
  round: (m, d, sr) => sub({ mono: 1, osc: [{ t: 'sin' }, { t: 'tri', g: .5 }, { t: 'saw', g: .28 }], a: .005, d: .4, s: .7, r: .1, fc: 500, fe: 900, fd: .1, drive: 1.5 }, m, d, sr),
  saw: (m, d, sr) => sub({ mono: 1, osc: [{ t: 'saw' }, { t: 'saw', c: 9, g: .7 }, { t: 'sin', g: 1 }], a: .003, d: .22, s: .55, r: .07, fc: 420, fe: 2600, fd: .09, q: 1.6, drive: 1.2 }, m, d, sr),
  reese: (m, d, sr) => sub({ mono: 1, osc: [{ t: 'saw', c: -14, g: .7 }, { t: 'saw', c: 14, g: .7 }, { t: 'sin', g: 1.3 }], a: .008, d: .6, s: .8, r: .1, fc: 620, fe: 700, fd: .2, q: 1.2, drive: 1.4 }, m, d, sr),
  pluck: (m, d, sr) => sub({ osc: [{ t: 'saw', n: 2, det: 9 }, { t: 'sq', g: .4 }], a: .002, d: .11, s: 0, r: .3, fc: 700, fe: 4800, fd: .06, q: 1.8, key: .3 }, m, d + .1, sr),
  musicbox: (m, d, sr) => fm(BOX, m, d, sr),
  organ: (m, d, sr) => fm({ a: .003, r: .16, ops: [{ x: 1, g: 1, d: .3, i: .8, mx: 2, id: .06 }, { x: 2, g: .6, d: .22, pan: -.4 }, { x: 3, g: .35, d: .16, pan: .4 }, { x: .5, g: .6, d: .4 }] }, m, d, sr),
  choir: (m, d, sr) => { const s = sub({ osc: [{ t: 'saw', n: 5, det: 20 }], width: 1, a: Math.min(.3, d * .3), d: 2, s: .85, r: .7, fc: 1050, fe: 0, q: .8, vib: .004 }, m, d, sr); const f = [new SVF(), new SVF()], g = [new SVF(), new SVF()]; f.forEach((x) => x.set(620, 4, sr)); g.forEach((x) => x.set(1080, 5, sr)); s.forEach((c, k) => { for (let i = 0; i < c.length; i++) { const x = c[i]; c[i] = x * .3 + f[k].bp(x) + g[k].bp(x) * .8; } }); return s; },
  warm: (m, d, sr) => sub({ osc: [{ t: 'saw', n: 5, det: 16 }, { t: 'tri', g: .5 }], width: 1, a: Math.min(.25, d * .25), d: 2, s: .85, r: .6, fc: 1150, fe: 500, fa: .4, fd: 1.4, q: .7 }, m, d, sr),
  tape: (m, d, sr) => sub({ osc: [{ t: 'tri', n: 3, det: 13 }, { t: 'saw', n: 2, det: 15, g: .3 }], width: 1, a: Math.min(.2, d * .2), d: 2, s: .8, r: .7, fc: 850, fe: 0, q: .7, vib: .005 }, m, d, sr),
};

// ------------------------------------------------------ drums
function perc(len, sr, fn) { const n = Math.floor(len * sr), a = new Float32Array(n); fn(a, n); return a; }
const KIT = {
  house: { kp: 1, kd: .26, kb: 1.6, sb: 1 }, lofi: { kp: .8, kd: .2, kb: 1.1, sb: .55, dull: 1 }, wave: { kp: 1, kd: .22, kb: 1.5, sb: .9, gate: 1 },
  phonk: { kp: .95, kd: .3, kb: 3.4, sb: .9 }, dnb: { kp: 1.2, kd: .16, kb: 1.9, sb: 1.2 }, trap: { kp: .9, kd: .42, kb: 1.8, sb: 1 }, euro: { kp: 1.15, kd: .24, kb: 2.8, sb: 1 }, boss: { kp: 1, kd: .3, kb: 2.4, sb: .9, gate: 1 },
};
const DRUMS = {
  kick: (k, sr) => [perc(k.kd * 2.4, sr, (a, n) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (47 * k.kp + 150 * Math.exp(-t / .022) + 260 * Math.exp(-t / .004)) / sr; a[i] = Math.tanh(Math.sin(TAU * p) * k.kb * 1.4) * Math.exp(-((t / k.kd) ** 1.6)) + rnd() * .25 * Math.exp(-t / .0025); } })],
  snare: (k, sr) => { const L = k.gate ? .32 : .28, mk = () => perc(L, sr, (a, n) => { const f = new SVF(), h = new SVF(); f.set(k.dull ? 3800 : 9500, .7, sr); h.set(900 * k.sb, .8, sr); for (let i = 0; i < n; i++) { const t = i / sr, e = k.gate ? Math.exp(-t / .16) * (t < .2 ? 1 : Math.exp(-(t - .2) / .018)) : Math.exp(-t / (.06 + .02 * k.sb)); a[i] = h.hp(f.lp(rnd())) * e * .85 + Math.sin(TAU * (185 * k.sb * t + 1.4 * (1 - Math.exp(-t / .012)))) * Math.exp(-t / .06) * .75; } }); return [mk(), mk()]; },
  clap: (k, sr) => { const mk = () => perc(.3, sr, (a, n) => { const f = new SVF(); f.set(1500, 1.3, sr); for (let i = 0; i < n; i++) { const t = i / sr; let e = Math.exp(-Math.max(0, t - .024) / .065) * (t > .024 ? 1 : 0); for (const o of [0, .009, .017]) if (t >= o && t < o + .009) e = Math.exp(-(t - o) / .004); a[i] = f.bp(rnd()) * e; } }); return [mk(), mk()]; },
  hat: (k, sr) => [perc(.07, sr, (a, n) => { const f = new SVF(); f.set(k.dull ? 5500 : 8200, .9, sr); for (let i = 0; i < n; i++) a[i] = f.hp(rnd()) * Math.exp(-i / sr / .014); })],
  open: (k, sr) => { const mk = () => perc(.28, sr, (a, n) => { const f = new SVF(); f.set(7200, .9, sr); for (let i = 0; i < n; i++) a[i] = f.hp(rnd()) * Math.exp(-i / sr / .075); }); return [mk(), mk()]; },
  jingle: (k, sr) => { const fs = [5200, 6130, 7350, 8420, 9900]; return [perc(.16, sr, (a, n) => { const f = new SVF(); f.set(6000, .8, sr); for (let i = 0; i < n; i++) { const t = i / sr; let x = 0; for (const q of fs) x += Math.sin(TAU * q * t); a[i] = (x * .12 + f.hp(rnd()) * .5) * Math.exp(-t / .035) * (1 - Math.exp(-t / .002)); } })]; },
  tom: (k, sr) => [perc(.7, sr, (a, n) => { let p = 0; const f = new SVF(); f.set(700, .7, sr); for (let i = 0; i < n; i++) { const t = i / sr; p += (62 + 55 * Math.exp(-t / .04)) / sr; a[i] = Math.tanh((Math.sin(TAU * p) + .4 * Math.sin(TAU * p * 1.51)) * 1.3) * Math.exp(-t / .17) + f.lp(rnd()) * Math.exp(-t / .03) * .7; } })],
  crash: (k, sr) => { const mk = () => perc(2.2, sr, (a, n) => { const f = new SVF(); f.set(k.dull ? 3500 : 5200, .6, sr); for (let i = 0; i < n; i++) { const t = i / sr; a[i] = f.hp(rnd()) * (Math.exp(-t / .5) * .8 + Math.exp(-t / .05) * .5); } }); return [mk(), mk()]; },
  boom: (k, sr) => [perc(1.6, sr, (a, n) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (38 + 60 * Math.exp(-t / .09)) / sr; a[i] = Math.tanh(Math.sin(TAU * p) * 1.6) * Math.exp(-t / .4); } })],
  riser: (k, sr, d) => { const mk = () => perc(d, sr, (a, n) => { const f = new SVF(); for (let i = 0; i < n; i++) { const u = i / n; if (i % 32 === 0) f.set(300 + 7500 * u * u, 2.2, sr); a[i] = f.bp(rnd()) * u * u; } }); return [mk(), mk()]; },
  // interface / feedback
  thud: (k, sr) => [perc(.13, sr, (a, n) => { const f = new SVF(); f.set(480, 1.2, sr); for (let i = 0; i < n; i++) { const t = i / sr; a[i] = (f.lp(rnd()) * 1.6 + Math.sin(TAU * (120 - 200 * t) * t) * .6) * Math.exp(-t / .03); } })],
  tick: (k, sr) => [perc(.05, sr, (a, n) => { for (let i = 0; i < n; i++) { const t = i / sr; a[i] = Math.sin(TAU * 1760 * t) * Math.exp(-t / .01); } })],
  whoosh: (k, sr) => { const mk = () => perc(.34, sr, (a, n) => { const f = new SVF(); for (let i = 0; i < n; i++) { const u = i / n; if (i % 32 === 0) f.set(900 + 6500 * u, 1.8, sr); a[i] = f.bp(rnd()) * Math.sin(Math.PI * u) ** 2; } }); return [mk(), mk()]; },
  nova: (k, sr) => { const mk = (pan) => perc(2.4, sr, (a, n) => { for (let j = 0; j < 14; j++) { const f = hz(72 + [0, 4, 7, 12, 16, 19, 24][j % 7] + (j > 6 ? 12 : 0)), o = Math.floor(j * .045 * sr), g = .5 + .5 * Math.sin(j * 2 + pan); for (let i = 0; i + o < n; i++) { const t = i / sr; a[i + o] += Math.sin(TAU * f * t) * Math.exp(-t / .35) * g * .3; } } }); return [mk(0), mk(2)]; },
  rain: (k, sr) => { const mk = () => { const n = sr * 4, a = new Float32Array(n), f = new SVF(); f.set(2600, .6, sr); for (let i = 0; i < n; i++) a[i] = f.lp(rnd()) * .25; for (let j = 0; j < 260; j++) { const o = Math.floor((rnd() + 1) / 2 * (n - 900)), g = (rnd() + 1) * .25, w = 1500 + 2500 * (rnd() + 1); for (let i = 0; i < 900; i++) a[o + i] += Math.sin(TAU * w * i / sr) * Math.exp(-i / 110) * g; } for (let i = 0; i < 2000; i++) { const u = i / 2000; a[i] = a[i] * u + a[n - 2000 + i] * (1 - u); } return a.slice(0, n - 2000); }; return [mk(), mk()]; },
};
const LEVEL = { kick: .95, snare: .8, clap: .75, hat: .6, open: .55, jingle: .5, tom: .9, crash: .5, boom: .8, riser: .5, thud: .5, tick: .4, whoosh: .4, nova: .5, rain: .3 };

export const isDrum = (i) => i in DRUMS;
export function render({ i, m, d, kit }, sr) {
  seed = 7 + (m || 0) * 131;
  if (DRUMS[i]) return finish(DRUMS[i](KIT[kit] || KIT.house, sr, d || 2), LEVEL[i], sr);
  if (!INST[i]) throw new Error('no instrument ' + i);
  return finish(INST[i](m, d, sr), .8, sr);
}
export function impulse(sr, len = 2.6) {
  const n = Math.floor(sr * len), out = [new Float32Array(n), new Float32Array(n)]; seed = 99;
  for (const c of out) { let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = .75 * Math.exp(-t / .7) + .08; lp += (rnd() - lp) * k; c[i] = i < sr * .014 ? 0 : lp * Math.exp(-t / .5) * .5; } }
  return out;
}
export const quant = (d) => Math.min(4, Math.max(.2, Math.round(d * 10) / 10));
