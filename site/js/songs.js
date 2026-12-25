// Song data + arranger. Everything musical lives here as compact notation.
//   melody:  "F#5:1.5 E5:.5 .:2"   note:beats, "." = rest, "|" = bar line (cosmetic)
//   chords:  "Bm:2 G:2 D"          chord:beats (default = one bar)
//   grooves: one character per step, stretched over one bar; "|" alternates bars

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7, 12], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11], add9: [0, 4, 7, 14], sus4: [0, 5, 7], dim: [0, 3, 6], aug: [0, 4, 8],
};
const pitchClass = (s) => PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
export function midi(s) {
  const m = /^([A-G][#b]?)(\d)$/.exec(s);
  if (!m) throw new Error('bad note ' + s);
  return pitchClass(m[1]) + 12 * (+m[2] + 1);
}
export function parseMelody(str, def = 1) {
  let b = 0; const out = [];
  for (const tok of str.split(/[\s|]+/).filter(Boolean)) {
    const [n, l] = tok.split(':'); const d = l ? +l : def;
    if (!(d > 0)) throw new Error('bad length ' + tok);
    if (n !== '.') out.push({ b, d, m: midi(n) });
    b += d;
  }
  return { notes: out, beats: b };
}
export function parseChords(str, def) {
  let b = 0; const out = [];
  for (const tok of str.split(/[\s|]+/).filter(Boolean)) {
    const [n, l] = tok.split(':'); const d = l ? +l : def;
    const m = /^([A-G][#b]?)(.*)$/.exec(n);
    if (!m || !QUAL[m[2]]) throw new Error('bad chord ' + tok);
    out.push({ b, d, root: (pitchClass(m[1]) + 12) % 12, q: QUAL[m[2]] });
    b += d;
  }
  return { chords: out, beats: b };
}
const rep = (s, n) => Array(n).fill(s).join(' | ');

// ---------------------------------------------------------------- grooves
const G = {
  none: {},
  soft: { k: 'x.......x.......', h: '..o...o...o...o.' },
  house: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', h: 'o.oxo.oxo.oxo.ox' },
  houseUp: { k: 'x...x...x...x...', c: '....x.......x..o', o: '..x...x...x...x.', h: 'xoxoxoxoxoxoxoxo', s: '........|......x.' },
  lofi: { k: 'x..........o............', s: '............x...........', h: 'x...o...o...x...o...o...' },
  lofi2: { k: 'x.......o..x..........o.', s: '............x..........o', h: 'x.o.o...x.o.x.o.o...x.o.' },
  synthwave: { k: 'x.......x.......', s: '....x.......x...', h: 'x.o.x.o.x.o.x.o.' },
  synthwave2: { k: 'x.....x.x.......', s: '....x.......x..o', h: 'xoxoxoxoxoxoxoxo', o: '..............x.' },
  dnb: { k: 'x.........x.....x.........x.....', s: '....x.......x.......x.......x...', h: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.oo' },
  dnb2: { k: 'x.........x.....x..x......x.....', s: '....x..o.o..x.......x..o.o..x..o', h: 'x.o.x.oox.o.x.o.x.o.x.oox.o.x.oo', o: '..x...............x.............' },
  sleigh: { j: 'x.o.x.o.x.o.' },
  winter: { k: 'x...........|x.......x...', c: '........x...', j: 'x.o.x.o.x.o.' },
  winter2: { k: 'x...x...x...', s: '....x...x...|....x...x.x.', j: 'x.o.x.o.x.o.', h: 'xooxooxooxoo' },
  euro: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.' },
  euro2: { k: 'x...x...x...x...', c: '....x.......x...|....x.......x.xx', o: '..x...x...x...x.', h: 'xxoxxxoxxxoxxxox' },
  future: { k: 'x.....x...x.....', s: '........x.......', h: 'x.o.x.o.x.o.xooo' },
  future2: { k: 'x..x..x...x..x..', s: '........x.......', c: '........x......o', h: 'xoxoxooxxoxoxxxx', o: '......x.......x.' },
  sneak: { t: 'x.......o.......' },
  march: { t: 'x...o...x...o.o.', h: '..o...o...o...o.' },
  stomp: { k: 'x...x...x...x...', t: 'x.......x.....x.', s: '....x.......x...', h: 'o.o.o.o.o.o.o.o.' },
  havoc: { k: 'x...x...x...x...', t: 'x.....x.x.....x.', s: '....x.......x.xx', h: 'xoxoxoxoxoxoxoxo', o: '..x...x...x...x.' },
};

// ---------------------------------------------------------------- melodies
const odeA = 'F#5 F#5 G5 A5 | A5 G5 F#5 E5 | D5 D5 E5 F#5 | F#5:1.5 E5:.5 E5:2';
const odeA2 = 'F#5 F#5 G5 A5 | A5 G5 F#5 E5 | D5 D5 E5 F#5 | E5:1.5 D5:.5 D5:2';
const odeB = 'E5 E5 F#5 D5 | E5 F#5:.5 G5:.5 F#5 D5 | E5 F#5:.5 G5:.5 F#5 E5 | D5 E5 A4:2';
const odeV = 'F#5 D5 F#5 D5 G5 D5 A5 D5 | A5 E5 G5 E5 F#5 C#5 E5 C#5 | D5 B4 D5 B4 E5 B4 F#5 B4 | F#5:1 A5:.5 E5:.5 E5:2';
const odeV2 = 'F#5 D5 F#5 D5 G5 D5 A5 D5 | A5 E5 G5 E5 F#5 C#5 E5 C#5 | D5 B4 D5 B4 E5 B4 F#5 A5 | E5:1 F#5:.5 D5:.5 D5:2';

const elH1 = 'E5 D#5 E5 B4 D5 C5', elH2 = 'A4:1 .:.5 C4 E4 A4', elH3 = 'B4:1 .:.5 E4 G#4 B4';
const elH4 = 'C5:1 .:.5 E4 E5 D#5', elH7 = 'B4:1 .:.5 E4 C5 B4';
const elA = [elH1, elH2, elH3, elH4, elH1, elH2, elH7].join(' | ');
const elPick = ' | A4:2 E5 D#5', elTurn = ' | A4:1 .:.5 B4 C5 D5';
const elB = 'E5:1.5 G4 F5 E5 | D5:1.5 F4 E5 D5 | C5:1.5 E4 D5 C5 | B4:1 .:.5 E4 E5:1 | . E5 E6:1 . D#5 | E5 .:1 D#5 E5 D#5';
const elCh = 'Am:3 Am:3 E:3 Am:3 Am:3 Am:3 E:3 Am:3';
const elCh2 = 'Fmaj7:3 Am7:3 E7:3 Am7:3 Fmaj7:3 Dm7:3 E7:3 Am7:3';

const tideA = `E5:1.5 D5:.5 C5 E5 | A5:1.5 G5:.5 F5 C5 | G5:1.5 E5:.5 G5 C6 | B5 A5:.5 G5:.5 D5:2 |
  E5:.5 A5:.5 C6 B5:.5 A5:.5 E5 | F5:.5 A5:.5 C6 B5:.5 A5:.5 F5 | G5:.5 C6:.5 E6 D6:.5 C6:.5 G5 | B5:.5 C6:.5 D6 B5:2`;
const tideA2 = `E5:.5 A4:.25 C5:.25 E5:.5 D5:.5 C5:.5 A4:.5 E5 | A5:.5 C5:.25 F5:.25 A5:.5 G5:.5 F5:.5 C5:.5 A5 |
  G5:.5 C5:.25 E5:.25 G5:.5 E5:.5 G5:.5 C6:.5 E6 | D6:.5 B5:.25 G5:.25 A5:.5 G5:.5 D5:2 |
  E5:.5 A5:.5 C6 B5:.5 A5:.5 E5 | F5:.5 A5:.5 C6 B5:.5 A5:.5 F5 | G5:.5 C6:.5 E6 D6:.5 C6:.5 G5 | B5:.5 C6:.5 D6 B5:2`;
const tideB = `C6:.75 A5:.75 F5:.5 A5 C6 | D6:.75 B5:.75 G5:.5 B5 D6 | E6:1.5 D6:.5 C6:.5 B5:.5 A5 | B5 G5 E5:2 |
  A5:.5 C6:.5 F6 E6:.5 C6:.5 A5 | B5:.5 D6:.5 G6 F6:.5 D6:.5 B5 | E6:.5 C6:.5 A5:.5 C6:.5 E6 A6 | A6:3 .:1`;

const caCh = 'D:1 A:1 Bm:1 F#m:1 G:1 D:1 G:1 A:1';
const caP1 = 'F#5 E5 D5 C#5 | B4 A4 B4 C#5';
const caP1h = 'F#6 E6 D6 C#6 | B5 A5 B5 C#6';
const caP2 = 'D5 C#5 B4 A4 | G4 F#4 G4 E4';
const caE = `D5 F#5 A5 G5 F#5 D5 F#5 E5 | D5 B4 D5 A5 G5 B5 A5 G5 |
  F#5 D5 E5 C#6 D6 F#6 A6 A5 | B5 G5 A5 F#5 D5 D6 D6:.75 C#6:.25`;
const caS = `A5:.5 F#5 G5 A5:.5 F#5 G5 A5 A4 B4 C#5 D5 E5 F#5 G5 | F#5:.5 D5 E5 F#5:.5 F#4 G4 A4 B4 A4 G4 A4 F#4 G4 A4 |
  G4:.5 B4 A4 G4:.5 F#4 E4 F#4 E4 D4 E4 F#4 G4 A4 B4 | G4:.5 B4 A4 B4:.5 C#5 D5 A4 B4 C#5 D5 E5 F#5 G5 A5`;
const caEnd = 'F#5:.5 A5:.5 D6 C#6:.5 A5:.5 F#5 | G5:.5 B5:.5 D6 B5:.5 G5:.5 A5';

const crA = 'Bb4 A4:.5 Bb4:.5 G4', crU = 'D5 C5:.5 D5:.5 Bb4', crH = 'Bb5 A5:.5 Bb5:.5 G5', crHU = 'D6 C6:.5 D6:.5 Bb5';
const crCh = 'Gm Bb Eb Cm Gm Bb Eb D';
const crB = `G5 G5:.5 F5:.5 Eb5 | G5 G5:.5 F5:.5 Eb5 | D5 D5:.5 C5:.5 Bb4 | D5 D5:.5 C5:.5 Bb4 |
  Eb5 Eb5:.5 D5:.5 C5 | D5 D5:.5 C5:.5 A4 | D4:.5 E4:.5 F#4:.5 G4:.5 A4:.5 Bb4:.5 | C5:.5 Bb4:.5 A4:.5 G4:.5 F#4`;
const crBh = `G5 G5:.5 F5:.5 Eb5 | G5 G5:.5 F5:.5 Eb5 | D5 D5:.5 C5:.5 Bb4 | D5 D5:.5 C5:.5 Bb4 |
  Eb5 Eb5:.5 D5:.5 C5 | D5 D5:.5 C5:.5 A4 | D5:.5 E5:.5 F#5:.5 G5:.5 A5:.5 Bb5:.5 | C6:.5 D6:.5 C6:.5 A5:.5 F#5`;
const crBCh = 'Eb Cm Bb Gm Cm D D D';

const ccA = 'C5:2 D5 F5 E5 D5 | G5:1 G5:1 G5 A5 E5 F5 | D5:1 D5:1 D5 F5 E5 D5 | C5 C6 B5 A5 G5 F5 E5 D5';
const ccAe = 'C5:2 D5 F5 E5 D5 | G5:1 G5:1 G5 A5 E5 F5 | D5:1 D5:1 D5 F5 E5 D5 | C5 G5 D5 E5 C5:2';
const ccB = `G5 E5 C5 E5 G5:1 C6:1 | A5 F5 C5 F5 A5:1 C6:1 | B5 G5 D5 G5 B5 A5 G5 F5 | E5 F5 G5 E5 C5:2 |
  G5 E5 C5 E5 G5:1 C6:1 | A5 F5 C5 F5 A5:1 C6:1 | D6 B5 G5 B5 D6 C6 B5 A5 | G5:1 G5:1 G5:2`;
const ccCh = 'C:2 G:2 C:4 G:4 C:2 G:2';

const stA = `D5:.5 F5:.5 A5:.75 G5:.75 F5:.5 D5:.5 C5:.5 | E5:.5 G5:.5 C6:.75 A5:.75 G5:.5 E5 | C6:.75 A5:.75 G5:.5 E5:.5 G5:.5 A5 | F5:.5 A5:.5 D6 C6:.5 A5:.5 F5 |
  D6:.75 C6:.75 A5:.5 F5:.5 A5:.5 C6 | E6:.75 D6:.75 C6:.5 G5:.5 C6:.5 D6 | E6:.5 C6:.5 A5:.5 C6:.5 E6:.5 G6:.5 E6 | F6 E6:.5 D6:.5 A5:2`;
const stB = `F6 D6 C6 A5 F5:.5 A5:.5 C6:.5 D6:.5 F6:1 | G6 E6 D6 C6 G5:.5 C6:.5 D6:.5 E6:.5 G6:1 | E6 C6 A5 G5 E5:.5 G5:.5 A5:.5 C6:.5 E6:1 | A5:.5 D6:.5 F6:.5 E6:.5 D6:1 A5:1 |
  F6 D6 C6 A5 F5:.5 A5:.5 C6:.5 D6:.5 F6:1 | G6 E6 D6 C6 G5:.5 C6:.5 D6:.5 E6:.5 G6:1 | A6:.5 G6:.5 E6:.5 C6:.5 E6:.5 D6:.5 C6:.5 A5:.5 | D6:1.5 E6:.5 F6:2`;
const stCh = 'Bbmaj7 C Am7 Dm7 Bbmaj7 C Am7 Dm7';

const kgB = 'B3 C#4 D4 E4 F#4 D4 F#4:1 | F4 C#4 F4:1 E4 C4 E4:1 | B3 C#4 D4 E4 F#4 D4 F#4 B4 | A4 F#4 D4 F#4 A4:2';
const kgF = 'F#4 G#4 A#4 B4 C#5 A#4 C#5:1 | D5 A#4 D5:1 C#5 A#4 C#5:1 | F#4 G#4 A#4 B4 C#5 A#4 C#5:1 | D5 A#4 D5:1 C#5:2';
const kgBc = 'Bm:4 C#:2 C:2 Bm:4 D:4', kgFc = 'F#:4 Daug:2 F#:2 F#:4 Daug:2 F#:2';

// ---------------------------------------------------------------- songs
export const SONGS = [
  {
    id: 'ode', band: 0.78, hz: 0.345, title: 'Daybreak', from: 'Ode to Joy', by: 'Beethoven', genre: 'Sunrise house', level: 1,
    colors: ['#ff6b4a', '#ffc53d', '#3df0d0', '#ff8fb8'], glow: '#ffd27a', ink: '#0b2530',
    bpm: 122, meter: 4, lead: 'sun', bassI: 'round', arpI: 'pluck', stabI: 'organ', padI: 'warm', kit: 'house',
    sections: [
      { bars: 2, c: 'D A', groove: 'soft', pad: 1, arp: '0.1.2.3.4.3.2.1.' },
      { bars: 8, m: [odeA, odeA2], c: 'D A Bm A D A Bm:2 A:2 D', groove: 'soft', pad: 1, bass: 'r-------r-------' },
      { bars: 8, m: [odeB, odeA2], c: 'A D A:2 D:2 E:2 A:2 D A Bm:2 A:2 D', groove: 'house', pad: 1, bass: '..r-..r-..r-..o-', arp: '0.1.2.1.3.1.2.1.', rise: 1 },
      { bars: 8, m: [odeV, odeV2], len: .5, c: 'Bm A G A Bm A G:2 A:2 D', groove: 'houseUp', crash: 1, pad: 1, stab: '..x..x..x.x..x..', bass: '..r-..r-..r-..o-', arp: '0.2.1.3.2.4.3.1.' },
      { bars: 4, m: odeB, c: 'A D A:2 D:2 E:2 A:2', groove: 'soft', pad: 1, arp: '0123432101234321', rise: 1 },
      { bars: 8, m: [odeV, odeV2], len: .5, oct: 1, c: 'Bm A G A Bm A G:2 A:2 D', groove: 'houseUp', crash: 1, pad: 1, stab: '..x..x..x.x..x..', bass: '..r-..r-..r-..o-', arp: '0.2.1.3.2.4.3.1.' },
      { bars: 1, m: 'D6:4', c: 'D', pad: 1, crash: 1, bass: 'r---------------' },
    ],
  },
  {
    id: 'elise', band: 0.95, hz: 0.392, title: 'Midnight', from: 'Für Elise', by: 'Beethoven', genre: 'Rainy lo-fi', level: 2,
    colors: ['#ffb347', '#7aa8ff', '#ffe29a', '#b18cff'], glow: '#ffcf87', ink: '#0a1030',
    bpm: 138, meter: 6, lead: 'keys', bassI: 'round', arpI: 'musicbox', stabI: 'keys', padI: 'tape', kit: 'lofi', rain: 1,
    sections: [
      { bars: 2, m: '.:11 E5 D#5', len: .5, c: 'Am:6 E7:3 E7:3', pad: 1, groove: 'none' },
      { bars: 4, m: elA + elPick, len: .5, c: elCh, pad: 1, groove: 'lofi', bass: 'r-----------r-----------' },
      { bars: 4, m: elA + elTurn, len: .5, c: elCh2, pad: 1, groove: 'lofi2', bass: 'r-------..f-r-------..o-', arp: '0...1...2...3...2...1...' },
      { bars: 3, m: elB, len: .5, c: 'C:3 G:3 Am:3 E:3 E:6', pad: 1, groove: 'lofi', bass: 'r-----------r-----------', arp: '0.1.2.3.2.1.0.1.2.3.2.1.' },
      { bars: 4, m: elA + elTurn, len: .5, c: elCh2, pad: 1, groove: 'lofi2', crash: 1, bass: 'r-------..f-r-------..o-', arp: '0...1...2...3...2...1...', stab: 'x...........x.......x...' },
      { bars: 3, m: elB, len: .5, oct: 0, c: 'C:3 G:3 Am:3 E:3 E:6', pad: 1, groove: 'lofi', bass: 'r-----------r-----------', arp: '0.1.2.3.2.1.0.1.2.3.2.1.', rise: 1 },
      { bars: 4, m: elA + ' | A4:3', len: .5, oct: 1, c: elCh2, pad: 1, groove: 'lofi2', crash: 1, bass: 'r-------..f-r-------..o-', arp: '0.1.2.3.4.3.2.1.0.1.2.3.', stab: 'x...........x.......x...' },
      { bars: 1, m: 'A5:3 A4:3', c: 'Am', pad: 1 },
    ],
  },
  {
    id: 'tide', hz: 0.39, title: 'Neon Tide', from: 'Original', by: 'Skysong', genre: 'Deep-sea synthwave', level: 2,
    colors: ['#00f0ff', '#ff3fa4', '#8affc1', '#c77dff'], glow: '#5cf7ff', ink: '#03141f',
    bpm: 104, meter: 4, lead: 'analog', bassI: 'saw', arpI: 'pluck', stabI: 'organ', padI: 'warm', kit: 'wave',
    sections: [
      { bars: 2, c: 'Am F', pad: 1, groove: 'soft', arp: '0123432101234321' },
      { bars: 8, m: tideA, c: 'Am F C G Am F C G', pad: 1, groove: 'synthwave', bass: 'r.r.r.r.r.r.r.r.' },
      { bars: 8, m: tideB, c: 'F G Am Em F G Am Am', pad: 1, groove: 'synthwave2', crash: 1, bass: 'r.rro.r.r.rro.r.', arp: '0.1.2.3.4.3.2.1.' },
      { bars: 8, m: tideA2, c: 'Am F C G Am F C G', pad: 1, groove: 'synthwave2', crash: 1, bass: 'r.r.o.r.r.r.o.r.', arp: '0123432101234321' },
      { bars: 8, m: tideB, tr: 2, c: 'F G Am Em F G Am Am', pad: 1, groove: 'synthwave2', crash: 1, bass: 'r.rro.r.r.rro.r.', arp: '0123432101234321', stab: 'x..x..x.........' },
      { bars: 1, m: 'A5:4', tr: 2, c: 'Am', pad: 1, crash: 1, bass: 'r---------------' },
    ],
  },
  {
    id: 'canon', band: 0.88, hz: 0.325, title: 'Blossom', from: 'Canon in D', by: 'Pachelbel', genre: 'Liquid drum & bass', level: 3,
    colors: ['#ff8ac4', '#7dffb0', '#fff1a8', '#ff5f8f'], glow: '#ffd9ec', ink: '#0a2418',
    bpm: 84, meter: 4, lead: 'crystal', bassI: 'reese', arpI: 'pluck', stabI: 'organ', padI: 'warm', kit: 'dnb',
    sections: [
      { bars: 2, m: caP1, c: caCh, pad: 1, groove: 'none', bass: 'r---r---r---r---' },
      { bars: 2, m: caP2, c: caCh, pad: 1, groove: 'none', bass: 'r---r---r---r---', arp: '0.1.2.1.0.1.2.1.', rise: 1 },
      { bars: 4, m: caE, len: .5, c: caCh + ' ' + caCh, pad: 1, groove: 'dnb', crash: 1, bass: 'r-..r-..r-..r-..' },
      { bars: 4, m: caS, len: .25, c: caCh + ' ' + caCh, pad: 1, groove: 'dnb2', crash: 1, bass: 'r-.or-..r-.or-..', arp: '0.2.1.3.0.2.1.3.' },
      { bars: 2, m: caP1h, c: caCh, pad: 1, groove: 'none', bass: 'r---r---r---r---', arp: '0123012301230123', rise: 1 },
      { bars: 4, m: caE, len: .5, c: caCh + ' ' + caCh, pad: 1, groove: 'dnb2', crash: 1, bass: 'r-.or-..r-.or-..', arp: '0123432101234321', stab: 'x.....x.........' },
      { bars: 4, m: caS, len: .25, oct: 0, c: caCh + ' ' + caCh, pad: 1, groove: 'dnb2', crash: 1, bass: 'r-.or-..r-.or-..', arp: '0.2.1.3.0.2.1.3.', stab: 'x.....x.........' },
      { bars: 2, m: caEnd, c: caCh, pad: 1, groove: 'dnb', bass: 'r---r---r---r---', arp: '0123012301230123' },
      { bars: 1, m: 'D6:4', c: 'D', pad: 1, crash: 1, bass: 'r---------------' },
    ],
  },
  {
    id: 'carol', band: 0.82, hz: 0.412, title: 'Winter Bells', from: 'Carol of the Bells', by: 'Leontovych', genre: 'Aurora trap', level: 3,
    colors: ['#6dffce', '#ff4d6d', '#a8e6ff', '#e8fff6'], glow: '#b5fff0', ink: '#061c2a',
    bpm: 164, meter: 3, lead: 'bell', bassI: 'reese', arpI: 'musicbox', stabI: 'choir', padI: 'choir', kit: 'trap',
    sections: [
      { bars: 4, c: 'Gm Gm Gm Gm', pad: 1, groove: 'sleigh' },
      { bars: 8, m: rep(crA, 8), c: crCh, pad: 1, groove: 'sleigh' },
      { bars: 8, m: rep(crU, 8), c: crCh, pad: 1, groove: 'winter', bass: 'r-----------', rise: 1 },
      { bars: 8, m: crB, c: crBCh, pad: 1, groove: 'winter2', crash: 1, bass: 'r---r---r-o-', arp: '0.1.2.3.2.1.' },
      { bars: 8, m: rep(crH, 8), c: crCh, pad: 1, groove: 'winter2', crash: 1, bass: 'r---r---r-o-', arp: '0.1.2.3.2.1.' },
      { bars: 4, m: rep(crHU, 4), c: 'Gm Bb Eb Cm', pad: 1, groove: 'sleigh', arp: '012321012321', rise: 1 },
      { bars: 8, m: crBh, c: crBCh, pad: 1, groove: 'winter2', crash: 1, bass: 'r-r-r-r-r-o-', arp: '012321012321', stab: 'x...........' },
      { bars: 8, m: rep(crHU, 4) + ' | ' + rep(crH, 4), c: crCh, pad: 1, groove: 'winter2', crash: 1, bass: 'r-r-r-r-r-o-', arp: '012321012321', stab: 'x...........' },
      { bars: 4, m: rep(crA, 3) + ' | G4:3', c: 'Gm Cm D Gm', pad: 1, groove: 'sleigh' },
      { bars: 2, m: 'G5:6', c: 'Gm Gm', pad: 1, crash: 1 },
    ],
  },
  {
    id: 'cancan', band: 0.82, hz: 0.405, title: 'Carnival', from: 'Can-Can', by: 'Offenbach', genre: 'Turbo eurodance', level: 4,
    colors: ['#ff3b30', '#ffd60a', '#19e3d6', '#ff7a00'], glow: '#ffe066', ink: '#2a0512',
    bpm: 144, meter: 4, lead: 'super', bassI: 'saw', arpI: 'pluck', stabI: 'organ', padI: 'warm', kit: 'euro',
    sections: [
      { bars: 4, c: 'C C G G', groove: 'euro', bass: '..r...r...r...o.', stab: 'x..x..x...x..x..', rise: 1 },
      { bars: 8, m: [ccA, ccAe], len: .5, c: ccCh + ' C:2 G:2 C:4 G:4 G:2 C:2', groove: 'euro', crash: 1, bass: '..r...r...r...o.' },
      { bars: 8, m: ccB, len: .5, c: 'C F G C C F G G', groove: 'euro2', pad: 1, bass: '..r...r...r...o.', arp: '0.1.2.3.2.1.2.1.', rise: 1 },
      { bars: 8, m: [ccA, ccAe], len: .5, c: ccCh + ' C:2 G:2 C:4 G:4 G:2 C:2', groove: 'euro2', crash: 1, pad: 1, bass: '..rr..rr..rr..oo', stab: '..x...x...x...x.', arp: '0.2.1.3.2.4.3.1.' },
      { bars: 8, m: ccB, len: .5, tr: 2, c: 'C F G C C F G G', groove: 'soft', pad: 1, arp: '0123432101234321', rise: 1 },
      { bars: 8, m: [ccA, ccAe], len: .5, tr: 2, c: ccCh + ' C:2 G:2 C:4 G:4 G:2 C:2', groove: 'euro2', crash: 1, pad: 1, bass: '..rr..rr..rr..oo', stab: '..x...x...x...x.', arp: '0.2.1.3.2.4.3.1.' },
      { bars: 1, m: 'C6:4', tr: 2, c: 'C', pad: 1, crash: 1, bass: 'r---------------' },
    ],
  },
  {
    id: 'starfall', band: 0.74, hz: 0.4, title: 'Starfall', from: 'Original', by: 'Skysong', genre: 'Candy future bass', level: 4,
    colors: ['#b66bff', '#f7ff5c', '#5cffc9', '#ff7de9'], glow: '#e9c8ff', ink: '#14072e',
    bpm: 126, meter: 4, lead: 'candy', bassI: 'saw', arpI: 'musicbox', stabI: 'super', padI: 'warm', kit: 'trap',
    sections: [
      { bars: 2, c: 'Bbmaj7 C', pad: 1, arp: '0123432101234321' },
      { bars: 8, m: stA, c: stCh, pad: 1, groove: 'soft', bass: 'r-------r-------' },
      { bars: 8, m: stB, len: .25, c: stCh, pad: 1, groove: 'future', crash: 1, bass: 'r-----r---r-----', arp: '0.1.2.3.4.3.2.1.', stab: 'x..x..x...x.....' },
      { bars: 8, m: stA, c: stCh, pad: 1, groove: 'future2', bass: 'r--r--r---r--o--', arp: '0123432101234321' },
      { bars: 8, m: stB, len: .25, tr: 2, c: stCh, pad: 1, groove: 'future2', crash: 1, bass: 'r--r--r---r--o--', arp: '0123432101234321', stab: 'x..x..x...x..x..' },
      { bars: 1, m: 'F6:4', tr: 2, c: 'F', pad: 1, crash: 1, bass: 'r---------------' },
    ],
  },
  {
    id: 'king', band: 0.9, hz: 0.385, title: 'Mountain King', from: 'In the Hall of the Mountain King', by: 'Grieg', genre: 'Accelerating boss fight', level: 5,
    colors: ['#ff5a1f', '#b4ff2b', '#ffb000', '#ff2a4d'], glow: '#ff9a4a', ink: '#1a0605',
    bpm: 96, meter: 4, lead: 'pizz', bassI: 'saw', arpI: 'pluck', stabI: 'brass', padI: 'choir', kit: 'boss',
    sections: [
      { bars: 1, gain: 1.7, c: 'Bm', groove: 'sneak', bass: 'r---....f---....' },
      { bars: 8, m: [kgB, kgB], len: .5, bpm: [96, 104], gain: 1.7, c: kgBc + ' ' + kgBc, groove: 'sneak', bass: 'r-..f-..r-..f-..' },
      { bars: 8, m: [kgF, kgF], len: .5, bpm: [104, 116], gain: 1.6, c: kgFc + ' ' + kgFc, groove: 'march', bass: 'r-..f-..r-..f-..' },
      { bars: 8, m: [kgB, kgB], len: .5, oct: 1, bpm: [116, 130], gain: 1.25, lead: 'marcato', c: kgBc + ' ' + kgBc, groove: 'march', pad: 1, bass: 'r-..f-..r-..f-..', rise: 1 },
      { bars: 8, m: [kgB, kgB], len: .5, oct: 1, bpm: [134, 146], lead: 'brass', c: kgBc + ' ' + kgBc, groove: 'stomp', pad: 1, crash: 1, bass: 'r.r.f.r.r.r.f.r.', stab: 'x.......x.......' },
      { bars: 8, m: [kgF, kgF], len: .5, oct: 1, bpm: [146, 158], lead: 'brass', c: kgFc + ' ' + kgFc, groove: 'havoc', pad: 1, crash: 1, bass: 'r.r.f.r.r.r.f.r.', stab: 'x.......x.......', arp: '0.1.2.1.0.1.2.1.', rise: 1 },
      { bars: 8, m: [kgB, kgB], len: .5, oct: 1, bpm: [160, 176], lead: 'brass', c: kgBc + ' ' + kgBc, groove: 'havoc', pad: 1, crash: 1, bass: 'rrr.frr.rrr.frr.', stab: 'x...x...x...x...', arp: '0121012101210121' },
      { bars: 3, m: 'B5:1 .:3 B5:1 .:2 F#5:.5 A#5:.5 | B5:4', bpm: 150, lead: 'brass', c: 'Bm Bm Bm', pad: 1, crash: 1, bass: 'r-..........r-..|r-..........f-f-|r---------------', stab: 'x...............', fill: 'king' },
    ],
  },
];

// ---------------------------------------------------------------- arranger
const DRUM = { k: 'kick', s: 'snare', c: 'clap', h: 'hat', o: 'open', j: 'jingle', t: 'tom' };
const DVOL = { k: 1, s: .8, c: .7, h: .34, o: .34, j: .36, t: .9 };
export const TIER_AT = [0, 8, 24, 50]; // combo needed for each band layer

export function compile(song) {
  const events = [], notes = [], bars = [], kicks = [];
  let t = 0;
  const M = song.meter;
  song.sections.forEach((sec, si) => {
    const e0 = events.length;
    const [b0, b1] = Array.isArray(sec.bpm) ? sec.bpm : [sec.bpm || song.bpm, sec.bpm || song.bpm];
    const t0 = t, barT = [];
    for (let i = 0; i < sec.bars; i++) {
      const spb = 60 / (b0 + (b1 - b0) * (i / Math.max(1, sec.bars - 1)));
      barT.push([t, spb]); bars.push({ t, spb, sec: si }); t += spb * M;
    }
    const time = (b) => { const i = Math.min(sec.bars - 1, Math.floor(b / M + 1e-6)); return barT[i][0] + (b - i * M) * barT[i][1]; };
    const spb = barT[0][1], tr = sec.tr || 0;
    const chords = parseChords(sec.c, M);
    if (Math.abs(chords.beats - sec.bars * M) > 1e-6) throw new Error(`${song.id}#${si} chords ${chords.beats} != ${sec.bars * M}`);
    chords.chords.forEach((c) => { c.root = (c.root + tr + 12) % 12; });
    const chordAt = (b) => chords.chords.findLast((c) => c.b <= b + 1e-6);

    if (sec.m) {
      const mel = parseMelody(Array.isArray(sec.m) ? sec.m.join(' | ') : sec.m, sec.len || 1);
      if (Math.abs(mel.beats - sec.bars * M) > 1e-6) throw new Error(`${song.id}#${si} melody ${mel.beats} != ${sec.bars * M}`);
      for (const n of mel.notes) {
        const t1 = time(n.b), inBar = n.b % M;
        const w = inBar < 1e-6 ? 4 : Math.abs(inBar - M / 2) < 1e-6 ? 3 : Math.abs(inBar % 1) < 1e-6 ? 2 : Math.abs(inBar % .5) < 1e-6 ? 1 : 0;
        const c = chordAt(n.b), m = n.m + tr + 12 * (sec.oct || 0);
        let harm = m - 3; while (!c.q.some((q) => (c.root + q) % 12 === harm % 12) && harm > m - 12) harm--;
        notes.push({ t: t1, d: time(n.b + n.d - 1e-4) - t1, m, w, harm, g: sec.gain || 1, sec: si, lead: sec.lead || song.lead });
      }
    }
    // chordal parts
    for (const c of chords.chords) {
      const v = c.q.map((q) => { let m = 48 + c.root + q; while (m >= 69) m -= 12; while (m < 55) m += 12; return m; });
      const t1 = time(c.b), d = time(c.b + c.d - 1e-4) - t1;
      if (sec.pad) for (const m of new Set(v)) events.push({ t: t1, i: song.padI, m, d, v: .3, bus: 'pad' });
    }
    const steps = (pat, fn) => {
      const alts = pat.split('|');
      for (let b = 0; b < sec.bars; b++) {
        const p = alts[b % alts.length], st = M / p.length;
        for (let i = 0; i < p.length; i++) if (p[i] !== '.' && p[i] !== '-') {
          let l = 1; while (p[i + l] === '-') l++;
          fn(p[i], b * M + i * st, l * st, i);
        }
      }
    };
    if (sec.bass) steps(sec.bass, (ch, b, l) => {
      const c = chordAt(b); let m = 36 + c.root; if (m > 43) m -= 12;
      if (ch === 'o') m += 12; if (ch === 'f') m += c.q[2] || 7;
      const t1 = time(b); events.push({ t: t1, i: song.bassI, m, d: Math.max(.08, l * spb * .92), v: .8, bus: 'bass' });
    });
    if (sec.arp) steps(sec.arp, (ch, b, l, i) => {
      const c = chordAt(b), base = 60 + c.root - (c.root > 7 ? 12 : 0), n = c.q.length, k = +ch;
      events.push({ t: time(b), i: song.arpI, m: base + c.q[k % n] + 12 * Math.floor(k / n), d: .18, v: i % 4 ? .3 : .4, bus: 'arp', tier: 2, pan: i % 2 ? .5 : -.5 });
    });
    if (sec.stab) steps(sec.stab, (ch, b) => {
      const c = chordAt(b);
      for (const q of c.q) { let m = 48 + c.root + q; while (m >= 72) m -= 12; while (m < 58) m += 12; events.push({ t: time(b), i: song.stabI, m, d: .2, v: .26, bus: 'stab', tier: 1 }); }
    });
    const g = G[sec.groove || 'none'];
    for (const key in g) steps(g[key], (ch, b) => {
      const t1 = time(b);
      const fillBar = sec.rise && b >= (sec.bars - 1) * M;
      if (key === 'k' && fillBar && b >= sec.bars * M - M / 2) return;
      events.push({ t: t1, i: DRUM[key], v: DVOL[key] * (ch === 'o' ? .5 : 1), bus: 'drum', tier: key === 'h' || key === 'o' ? 1 : 0, drum: 1 });
      if (key === 'k') kicks.push(t1);
    });
    if (sec.rise) {
      const n = 2 * M, a = sec.bars * M - M;
      if (sec.groove !== 'none') for (let i = 0; i < n; i++) events.push({ t: time(a + i / 2), i: 'snare', v: .12 + .4 * i / n, bus: 'drum', drum: 1 });
      const rd = Math.min(sec.bars * M, 8) ; const rt = time(sec.bars * M - rd);
      events.push({ t: rt, i: 'riser', d: t - rt, v: .32, bus: 'drum', drum: 1, m: 60 });
    }
    if (sec.crash) { events.push({ t: t0, i: 'crash', v: .5, bus: 'drum', drum: 1 }); events.push({ t: t0, i: 'boom', v: .6, bus: 'drum', drum: 1 }); }
    if (sec.gain) for (let i = e0; i < events.length; i++) events[i].v *= sec.gain;
    if (sec.fill === 'king') for (const b of [0, 4, 6, 6.5, 7, 7.5, 8]) { events.push({ t: time(b), i: 'tom', v: 1, bus: 'drum', drum: 1 }); events.push({ t: time(b), i: 'kick', v: 1, bus: 'drum', drum: 1 }); }
  });
  events.sort((a, b) => a.t - b.t); notes.sort((a, b) => a.t - b.t); kicks.sort((a, b) => a - b);
  return { song, events, notes, bars, kicks, end: t };
}

// ---------------------------------------------------------------- charter
// Every difficulty plays the *whole* melody. On lower difficulties one tile
// carries the quick notes that follow it, so the tune is never thinned out.
export const DIFFS = [
  { id: 'easy', name: 'Easy', gap: .5, speed: 1.9, doubles: 0, hold: 1.1 },
  { id: 'normal', name: 'Normal', gap: .27, speed: 1.55, doubles: 0, hold: .85 },
  { id: 'hard', name: 'Hard', gap: .12, speed: 1.2, doubles: 1, hold: .7 },
];
export function chart(comp, diff) {
  const src = comp.notes, gap = diff.gap;
  const order = src.map((n, i) => i).sort((a, b) => (src[b].w + Math.min(src[b].d, 1) * 1.2) - (src[a].w + Math.min(src[a].d, 1) * 1.2) || a - b);
  const keep = new Uint8Array(src.length); keep[0] = 1;
  for (const i of order) {
    if (keep[i]) continue; let ok = true;
    for (let j = i - 1; j >= 0 && src[i].t - src[j].t < gap - .005; j--) if (keep[j]) { ok = false; break; }
    for (let j = i + 1; ok && j < src.length && src[j].t - src[i].t < gap - .005; j++) if (keep[j]) ok = false;
    if (ok) keep[i] = 1;
  }
  const tiles = [];
  src.forEach((n, i) => {
    if (keep[i]) tiles.push({ t: n.t, lane: 0, dur: 0, sounds: [n], w: n.w, m: n.m });
    else tiles[tiles.length - 1].sounds.push(n);
  });
  // lanes follow pitch: low notes left, high notes right, relative to the current phrase
  let prev = null;
  tiles.forEach((k, i) => {
    let lo = 1e9, hi = -1e9;
    for (let j = Math.max(0, i - 5); j < Math.min(tiles.length, i + 6); j++) if (Math.abs(tiles[j].t - k.t) < 2.6) { lo = Math.min(lo, tiles[j].m); hi = Math.max(hi, tiles[j].m); }
    let l = hi - lo < 1 ? (prev ? prev.lane : 1) : Math.min(3, Math.floor((k.m - lo) / (hi - lo + .01) * 4));
    if (prev && prev.m !== k.m && prev.lane === l) {
      const dir = Math.sign(k.m - prev.m); l += dir; if (l < 0) l = 1; if (l > 3) l = 2;
    } else if (prev && prev.m === k.m) {
      l = k.t - prev.t < .3 ? (prev.lane + (prev.lane < 2 ? 1 : -1)) : prev.lane;
    }
    k.lane = l; prev = k;
    const last = k.sounds[k.sounds.length - 1];
    if (k.sounds.length === 1 && last.d >= diff.hold) k.dur = last.d * .86;
  });
  if (diff.doubles) {
    const extra = []; let lastT = -9;
    tiles.forEach((k, i) => {
      const prevT = i ? tiles[i - 1].t : -9, nextT = i + 1 < tiles.length ? tiles[i + 1].t : 1e9;
      if (k.w >= 3 && k.t - lastT > 1.3 && k.t - prevT > .17 && nextT - k.t > .17) {
        const near = (l) => tiles.some((q) => q !== k && q.lane === l && Math.abs(q.t - k.t) < .34);
        const lane = [k.lane >= 2 ? k.lane - 2 : k.lane + 2, 3 - k.lane, (k.lane + 1) % 4].find((l) => !near(l));
        if (lane === undefined) return;
        lastT = k.t; const n = k.sounds[0];
        extra.push({ t: k.t, lane, dur: k.dur, sounds: [{ ...n, m: n.harm, harm: 0, soft: 1 }], w: k.w, m: n.harm, twin: 1 }); k.twin = 1;
      }
    });
    tiles.push(...extra); tiles.sort((a, b) => a.t - b.t || a.lane - b.lane);
  }
  // a held lane must be free until it is released
  for (let l = 0; l < 4; l++) {
    const inLane = tiles.filter((k) => k.lane === l);
    for (let i = 0; i + 1 < inLane.length; i++) if (inLane[i].dur) {
      inLane[i].dur = Math.min(inLane[i].dur, inLane[i + 1].t - inLane[i].t - .16); if (inLane[i].dur < .35) inLane[i].dur = 0;
    }
  }
  tiles.forEach((k, i) => { k.id = i; });
  return tiles;
}
