import { SONGS, DIFFS, compile } from './songs.js';
import { AudioEngine, noteJob } from './audio.js';
import { Gfx, hex } from './gfx.js';
import { Game } from './game.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('skysong.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('skysong.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const settings = { offset: 0, speed: 1, haptics: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...store.get('settings', {}) };
const best = store.get('best', {}), stats = { stars: 0, runs: 0, combo: 0, ...store.get('stats', {}) };
let song = Math.max(0, SONGS.findIndex((s) => s.id === store.get('song', ''))), diff = store.get('diff', 0), screen = 'title', gfx;

const audio = new AudioEngine();
try { gfx = new Gfx($('#view')); } catch (e) { $('#boot').textContent = 'Skysong needs WebGL 2, which this browser does not offer. Please update it or try another one.'; throw e; }

// ------------------------------------------------------------------ screens
function show(name) { screen = name; document.body.dataset.screen = name; for (const s of $$('.screen')) { const on = s.id === name; s.inert = !on; s.classList.toggle('on', on); } }

// ------------------------------------------------------------------ HUD
let shownScore = 0, target = 0, hintT;
const pop = (el, cls = 'pop') => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const ui = {
  score(v) { target = v; if (!v) { shownScore = 0; $('#score').textContent = '0'; } },
  combo(n, tier) { const e = $('#combo'); e.dataset.tier = tier; e.classList.toggle('on', n >= 4); $('#comboN').textContent = n; $('#mult').textContent = '×' + (tier + 1); if (n >= 4) pop($('#comboN')); },
  judge(g, side) { const e = $('#judge'); e.textContent = { perfect: 'Perfect', great: 'Great', good: 'Good', miss: 'Miss' }[g]; e.dataset.g = g; e.dataset.side = side; pop(e); },
  meter(v, on) { $('#meter').style.transform = `scaleX(${v.toFixed(3)})`; $('#novabar').classList.toggle('on', on); },
  progress(v) { $('#prog').style.transform = `scaleX(${v.toFixed(4)})`; },
  nova(on) { document.body.classList.toggle('nova', on); if (on) ui.layer('Supernova ×2'); },
  layer(t) { const e = $('#layer'); e.textContent = t; pop(e); },
  hint(t, ms) { const e = $('#hint'); clearTimeout(hintT); e.textContent = t; e.classList.toggle('on', !!t); if (ms) hintT = setTimeout(() => ui.hint(''), ms); },
  learned: () => store.set('settings', settings),
  finish: (r) => results(r),
};
const game = new Game(audio, gfx, ui, settings);

// ------------------------------------------------------------------ menu
let pos = song, vel = null, previewRun = 0;
const key = (s = song, d = diff) => SONGS[s].id + '.' + DIFFS[d].id;
function paintMenu() {
  const s = SONGS[song]; document.body.style.setProperty('--glow', s.glow); s.colors.forEach((c, i) => document.body.style.setProperty('--c' + i, c));
  $('#mTitle').textContent = s.title; $('#mFrom').textContent = s.from === 'Original' ? 'Skysong original' : `${s.from}, ${s.by}`; $('#mGenre').textContent = s.genre;
  $('#mLevel').textContent = '●'.repeat(s.level) + '○'.repeat(5 - s.level); $('#mLevel').setAttribute('aria-label', `Difficulty ${s.level} of 5`);
  pop($('#card'), 'swap'); paintBest(); $$('#dots button').forEach((d, i) => d.setAttribute('aria-current', i === song));
  store.set('song', SONGS[song].id); nearby();
}
// everything the player has earned lives in localStorage; bank it whenever a run stops, finished or not
function bank() {
  if (!game.sky || game.banked) return; game.banked = true; if (game.auto) return;
  stats.stars += game.sky.filter((n) => n.st === 1).length; stats.combo = Math.max(stats.combo, game.best); store.set('stats', stats); store.set('open', null); paintStats();
}
function paintStats() {
  const v = Object.values(best); $('#stars').textContent = '★ ' + fmt(stats.stars); $('#stars').setAttribute('aria-label', fmt(stats.stars) + ' stars lit'); $('#stars').hidden = !stats.stars;
  $('#sStats').innerHTML = [['Stars lit', fmt(stats.stars)], ['Songs finished', fmt(stats.runs)], ['Best combo', fmt(stats.combo)], ['S ranks', `${v.filter((b) => b.rank === 'S').length} of ${SONGS.length * DIFFS.length}`]].map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join('');
}
function paintBest() {
  const b = best[key()]; $('#mBest').innerHTML = b ? `<b>${b.rank}</b> ${fmt(b.score)}${b.full ? ' <i>Full combo</i>' : ''}` : 'Not played yet';
  $$('#diffs button').forEach((e, i) => { e.setAttribute('aria-pressed', i === diff); e.querySelector('span').textContent = best[key(song, i)]?.rank || ''; });
}
function go(i, sound = true) { i = Math.max(0, Math.min(SONGS.length - 1, i)); if (i === song) return; song = i; paintMenu(); if (sound) preview(); }
async function preview() {
  const run = ++previewRun, s = SONGS[song]; if (!audio.ready) await audio.unlock();
  await new Promise((r) => setTimeout(r, 260)); if (run !== previewRun || screen !== 'menu') return;
  const c = compile(s); // the hook: first strong section
  const start = c.notes[0].t, ns = c.notes.filter((n) => n.t - start < 3.6).slice(0, 18);
  await audio.load(ns.map(noteJob)); if (run !== previewRun || screen !== 'menu') return;
  audio.stop(.15); audio.desk.setTempo(60 / s.bpm); const t0 = audio.ctx.currentTime + .08; for (const n of ns) audio.lead(n, t0 + n.t - start, .75);
  menuNotes = ns.map((n) => ({ at: t0 + n.t - start, m: n.m }));
}
let menuNotes = [];
const stopPreview = () => { previewRun++; menuNotes = []; audio.stop(.12); };

SONGS.forEach((s, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', s.title); b.onclick = () => go(i); $('#dots').append(b); });
DIFFS.forEach((d, i) => { const b = document.createElement('button'); b.innerHTML = `${d.name}<span></span>`; b.onclick = () => { diff = i; store.set('diff', i); audio.fx('tick'); paintBest(); }; $('#diffs').append(b); });
let drag = null;
$('#menu').addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) drag = { x: e.clientX, id: e.pointerId, moved: 0 }; });
addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { drag.moved = (e.clientX - drag.x) / innerWidth; pos = Math.max(-.12, Math.min(SONGS.length - .88, song - drag.moved * 1.1)); $('#card').style.transform = `translateX(${drag.moved * 60}%)`; $('#card').style.opacity = 1 - Math.min(1, Math.abs(drag.moved) * 1.6); } });
const endDrag = (e) => { if (!drag || e.pointerId !== drag.id) return; const m = drag.moved; drag = null; $('#card').style.transform = $('#card').style.opacity = ''; if (Math.abs(m) > .14) go(song - Math.sign(m)); };
addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
$('#prev').onclick = () => go(song - 1); $('#next').onclick = () => go(song + 1);

// ------------------------------------------------------------------ play
let wake, starting = false;
const lockWake = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } };
async function play(auto = false) {
  if (starting) return; starting = true; stopPreview(); show('load'); $('#loadName').textContent = SONGS[song].title;
  const prog = (v) => { $('#ring').style.setProperty('--v', v); $('#loadPct').textContent = Math.round(v * 100) + '%'; };
  try { prog(0); await audio.unlock(); await Promise.all([game.prepare(SONGS[song], DIFFS[diff], auto, prog), art(SONGS[song])]); }
  catch (e) { console.error(e); starting = false; show('menu'); toast('Could not start the sound engine. Please try again.'); return; }
  starting = false; pos = song; document.body.classList.remove('nova'); document.body.classList.toggle('auto', auto); show('play'); game.start(); game.banked = false; lockWake();
  if (document.hidden) pause();
}
function pause() { if (screen !== 'play' || !game.active || game.done) return; ui.hint(''); game.paused = true; audio.held = true; audio.ctx.suspend(); show('pause'); $('#pName').textContent = SONGS[song].title; }
let resumeRun = 0;
async function resume() {
  const run = ++resumeRun; show('play'); // short count-in so nobody is ambushed
  for (const n of ['3', '2', '1']) { if (screen !== 'play' || run !== resumeRun) return; ui.hint(n); await new Promise((r) => setTimeout(r, 420)); }
  if (screen !== 'play' || run !== resumeRun) return;
  ui.hint(''); audio.held = false; await audio.ctx.resume(); game.down.clear(); for (let l = 0; l < 4; l++) game.letGo(l); game.paused = false; lockWake();
}
async function quit(to) { bank(); game.end(true); game.paused = false; audio.held = false; await audio.ctx.resume(); wake?.release?.(); document.body.classList.remove('nova'); if (to === 'again') play(game.auto); else { show('menu'); paintMenu(); } }
const field = $('#play');
field.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; e.preventDefault(); game.pointerDown(e.pointerId, e.clientX, e.clientY, e.timeStamp); });
addEventListener('pointermove', (e) => { if (game.active) game.pointerMove(e.pointerId, e.clientX, e.clientY); });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => game.pointerUp(e.pointerId));
const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
addEventListener('keydown', (e) => {
  if (e.repeat) { if (screen === 'play') e.preventDefault(); return; }
  if (screen === 'play') { if (e.code === 'Escape') pause(); else if (e.code in KEYS) { e.preventDefault(); game.hitLane(KEYS[e.code], e.code, e.timeStamp); } }
  else if ($('dialog[open]')) return;
  else if (screen === 'menu') { if (e.code === 'ArrowLeft') go(song - 1); if (e.code === 'ArrowRight') go(song + 1); if (e.code === 'Enter' && e.target === document.body) play(); }
  else if (screen === 'pause' && e.code === 'Escape') resume();
  else if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space') && e.target === document.body) enter();
});
addEventListener('keyup', (e) => game.pointerUp(e.code));
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.active) bankLater(); pause(); if (screen === 'menu') stopPreview(); } });

// the system may kill a backgrounded app without warning, so note what is at stake
function bankLater() { if (!game.auto && !game.banked) store.set('open', { stars: game.sky.filter((n) => n.st === 1).length, combo: game.best }); }
{ const o = store.get('open', null); if (o) { stats.stars += o.stars; stats.combo = Math.max(stats.combo, o.combo); store.set('stats', stats); store.set('open', null); } }

// ------------------------------------------------------------------ results
async function results(r) {
  if (!game.auto) stats.runs++; bank(); game.end(); wake?.release?.(); document.body.classList.remove('nova'); show('result');
  const s = SONGS[song], b = best[key()], auto = game.auto, record = !auto && (!b || r.score > b.score);
  if (!auto) { best[key()] = { score: Math.max(r.score, b?.score || 0), rank: record ? r.rank : b.rank, full: r.full || !!b?.full }; store.set('best', best); }
  $('#rTitle').textContent = s.title; $('#rDiff').textContent = auto ? 'Listening mode' : DIFFS[diff].name; $('#rRank').textContent = auto ? '♪' : r.rank; $('#rRank').dataset.r = r.rank;
  $('#rScore').textContent = fmt(r.score); $('#rNote').textContent = auto ? 'Now try playing it yourself' : r.full ? 'Full combo. Every star is lit.' : record && b ? 'New personal best' : r.count.miss <= 3 ? 'So close to a full sky' : 'Hit more notes to fill in the sky';
  $('#rStats').innerHTML = [['Perfect', r.count.perfect], ['Great', r.count.great], ['Good', r.count.good], ['Miss', r.count.miss], ['Accuracy', (r.acc * 100).toFixed(1) + '%'], ['Best combo', r.best]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const n = r.early + r.late; $('#rTip').textContent = !auto && n > 24 && Math.max(r.early, r.late) / n > .85 ? `Most of your taps were ${r.early > r.late ? 'early' : 'late'}. Sync sound in settings can fix that.` : '';
  $('#next2').hidden = song === SONGS.length - 1; drawSky($('#sky'), false);
}
// the finished constellation, also used for the share picture
function drawSky(cv, share, box) {
  const d = share ? 1 : Math.min(3, devicePixelRatio || 1); if (!share) { cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d; }
  // solo notes can fall outside the melody's range, hence the clamping in at()
  const c = cv.getContext('2d'), [X, Y, W, H] = box || [0, 0, cv.width, cv.height], N = game.sky, end = N[N.length - 1].t, first = N[0].t, rows = 3, s = game.song;
  const at = (n) => Math.max(0, Math.min(.999, (n.m - game.lo) / (game.hi - game.lo + .1))), col = (n) => s.colors[Math.floor(at(n) * 4)]; let prev = null; c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (const n of N) {
    const u = (n.t - first) / (end - first + .01) * rows, row = Math.floor(u), x = X + W * (.05 + (u - row) * .9), y = Y + H * ((row + .88 - .76 * at(n)) / rows), k = W / 360;
    if (n.st === 1) {
      if (prev && prev.row === row) { c.strokeStyle = col(n); c.globalAlpha = .55; c.lineWidth = 1.3 * k; c.beginPath(); c.moveTo(prev.x, prev.y); c.lineTo(x, y); c.stroke(); }
      const r = (1.9 + n.w * .5) * k, g = c.createRadialGradient(x, y, 0, x, y, r * 2); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#fff'); g.addColorStop(.42, col(n) + 'c0'); g.addColorStop(1, col(n) + '00'); c.globalAlpha = 1; c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2, 0, 7); c.fill(); prev = { x, y, row };
    } else { prev = null; c.globalAlpha = .3; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 1 * k, 0, 7); c.fill(); }
  }
  c.restore();
}
async function share() {
  const s = game.song, r = game.result(), cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const c = cv.getContext('2d'), im = gfx.tex.get(s.id).img;
  c.drawImage(im, 0, 0, 1024, 1280, 0, 0, 1080, 1350); const g = c.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#0000'); g.addColorStop(.42, s.ink + 'aa'); g.addColorStop(1, s.ink); c.fillStyle = g; c.fillRect(0, 0, 1080, 1350);
  drawSky(cv, true, [40, 560, 1000, 520]); c.fillStyle = '#fff'; c.font = '700 76px Unbounded'; c.fillText(s.title, 70, 1190); c.font = '500 38px Outfit'; c.fillStyle = s.glow; c.fillText(game.auto ? 'sounds.wbg.gg' : `Rank ${r.rank}   ${fmt(r.score)}   ${DIFFS[diff].name}`, 72, 1255); c.fillStyle = '#ffffffb0'; c.font = '400 32px Outfit'; c.fillText('Skysong, sounds.wbg.gg', 72, 1306);
  const blob = await new Promise((k) => cv.toBlob(k, 'image/jpeg', .92)), file = new File([blob], `skysong-${s.id}.jpg`, { type: 'image/jpeg' });
  try { if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: 'I played this sky: https://sounds.wbg.gg' }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Picture saved');
}

// ------------------------------------------------------------------ settings + sync
function paintSettings() { $('#sSpeed').value = settings.speed; $('#sSpeedV').textContent = '×' + settings.speed.toFixed(1); $('#sOff').value = settings.offset; $('#sOffV').textContent = settings.offset + ' ms'; $('#sHap').checked = settings.haptics; $('#sCalm').checked = settings.calm; }
const save = () => { store.set('settings', settings); paintSettings(); };
$('#sSpeed').oninput = (e) => { settings.speed = +e.target.value; save(); }; $('#sOff').oninput = (e) => { settings.offset = +e.target.value; save(); };
$('#sHap').onchange = (e) => { settings.haptics = e.target.checked; save(); }; $('#sCalm').onchange = (e) => { settings.calm = e.target.checked; save(); };
let cal = null;
async function calibrate() {
  await audio.unlock(); stopPreview(); const c = audio.ctx, t0 = c.currentTime + .7, n = 12, gap = .6; for (let i = 0; i < n; i++) audio.desk.play(audio.get({ i: 'tick' }), audio.desk.bus.ui, t0 + i * gap, i % 4 ? .8 : 1.3, { rate: i % 4 ? 1 : 1.5 });
  const mine = cal = { t0, gap, n, taps: [] }; $('#calBtn').textContent = 'Tap here on every click'; $('#calBtn').classList.add('live');
  setTimeout(() => { if (cal !== mine) return; cal = null; $('#calBtn').classList.remove('live'); $('#calBtn').textContent = 'Sync by tapping'; const t = mine.taps.sort((a, b) => a - b);
    if (t.length < 6) { $('#calMsg').textContent = 'Too few taps to measure. Tap once per click.'; return; } settings.offset = Math.max(-100, Math.min(400, Math.round(t[t.length >> 1] * 200) * 5)); save(); $('#calMsg').textContent = `Synced: ${settings.offset} ms.`; }, (n * gap + 1.1) * 1000);
}
$('#calBtn').addEventListener('pointerdown', (e) => { if (!cal) return; const t = audio.now(e.timeStamp) - audio.latency - cal.t0, i = Math.round((t - .05) / cal.gap); if (i >= 0 && i < cal.n) cal.taps.push(t - i * cal.gap); });
$('#calBtn').onclick = () => { if (!cal) calibrate(); };
const openDlg = (id) => { paintSettings(); $('#calMsg').textContent = ''; $(id).showModal(); };
$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }));

// ------------------------------------------------------------------ install + offline
let installEvt = null, savedNote = false; const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (!standalone) $$('.install').forEach((b) => { b.hidden = false; b.onclick = async () => { if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; if (r.outcome === 'accepted') $$('.install').forEach((x) => { x.hidden = true; }); installEvt = null; } else openDlg('#howto'); }; });
$('#howto').dataset.os = isIOS ? 'ios' : 'other';
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; }); addEventListener('appinstalled', () => { $$('.install').forEach((b) => { b.hidden = true; }); toast('Installed. It works without internet.'); });
if ('serviceWorker' in navigator) {
  const first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => { $$('.offline').forEach((e) => { e.hidden = false; }); if (first) { if (screen === 'menu') toast('Saved for offline play'); else savedNote = true; } }).catch((e) => console.warn('offline mode unavailable', e));
  // a new version took over: switch to it, but never in the middle of something
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!first && screen === 'title') location.reload(); });
  navigator.storage?.persist?.().catch(() => {});
}
let toastT; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }

// ------------------------------------------------------------------ wiring
async function enter() { show('menu'); paintMenu(); if (savedNote) { savedNote = false; toast('Saved for offline play'); } try { await audio.unlock(); preview(); } catch (e) { console.error(e); toast('Sound could not start on this device'); } }
$('#title').addEventListener('click', (e) => { if (!e.target.closest('button') || e.target.closest('#start')) enter(); });
$('#playBtn').onclick = () => play(); $('#listen').onclick = () => play(true); $('#setBtn').onclick = () => openDlg('#settings'); $('#pauseBtn').onclick = pause;
$('#resume').onclick = resume; $('#restart').onclick = () => quit('again'); $('#leave').onclick = () => quit('menu');
$('#again').onclick = () => play(); $('#next2').onclick = () => { show('menu'); go(song + 1); }; $('#home').onclick = () => { show('menu'); paintMenu(); preview(); }; $('#share').onclick = share;
for (const n of ['pointerdown', 'touchend', 'click']) addEventListener(n, () => { if (audio.ctx && !audio.held && audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {}); }); // iOS suspends audio after calls
addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('resize', () => gfx.resize());
document.addEventListener('gesturestart', (e) => e.preventDefault());

// only worlds within reach of a swipe stay in graphics memory
async function nearby() {
  SONGS.forEach((s, i) => { if (Math.abs(i - song) > 3) gfx.drop(s.id); });
  for (const d of [0, 1, -1, 2, -2]) { const s = SONGS[song + d]; if (s) await art(s).catch(() => {}); }
}
const art = (s) => gfx.loadArt(s.id, `./art/${s.id}.webp`, s.hz);
let lastP = 0, tilt = 0;
function loop(p) {
  requestAnimationFrame(loop); const raw = p - lastP, dt = Math.min(.05, raw / 1000); lastP = p; gfx.pace(raw); const time = p / 1000;
  let st;
  if (game.comp && (screen === 'play' || screen === 'pause') && game.active) {
    if (!game.paused) game.step(dt); st = game.active ? game.draw(game.paused ? 0 : dt, time) : null; if (st && screen === 'pause') st.dim = .55;
    if (shownScore !== target) { shownScore += (target - shownScore) * Math.min(1, dt * 14); if (target - shownScore < 1) shownScore = target; $('#score').textContent = fmt(shownScore); }
  }
  if (!st) {
    if (screen === 'title') st = { a: 'title', vp: .52, beat: Math.max(0, Math.sin(time * 1.6)) ** 6 * .5, vivid: .75, glow: [1, .7, .5] };
    else {
      if (!drag) pos += (song - pos) * Math.min(1, dt * 7); const i = Math.max(0, Math.min(SONGS.length - 2, Math.floor(pos))), f = pos - i, s = SONGS[song]; let beat = 0;
      if (screen === 'menu' && audio.ctx) { const now = audio.ctx.currentTime; for (const n of menuNotes) if (now >= n.at && now < n.at + .5) beat = Math.max(beat, 1 - (now - n.at) * 2.4); for (const n of menuNotes) { const a = now - n.at; if (a > 0 && a < 3) { const lo = Math.min(...menuNotes.map((x) => x.m)), hi = Math.max(...menuNotes.map((x) => x.m)), u = (n.m - lo) / Math.max(1, hi - lo), c = hex(s.colors[Math.min(3, Math.floor(u * 3.99))]), x = gfx.w * (.16 + .68 * (n.at - menuNotes[0].at) / 3.6), y = gfx.h * (.40 - .22 * u); gfx.sprite(x, y, 30 * (1 + Math.exp(-a * 6) * 2), 30 * (1 + Math.exp(-a * 6) * 2), c, 1 - a / 3, 5); } } }
      st = { a: SONGS[i].id, b: SONGS[i + 1].id, mix: Math.max(0, Math.min(1, f)), slide: f, vp: screen === 'result' ? .3 : .42, beat: beat * .6, vivid: .85, glow: hex(s.glow), dim: screen === 'result' ? .5 : screen === 'load' ? .35 : 0 };
    }
  }
  gfx.frame({ time, energy: 0, nova: 0, calm: settings.calm, ...st });
}
(async () => {
  show('title'); paintSettings(); paintStats();
  await gfx.loadArt('title', './art/title.webp', .52); $('#boot').remove(); document.body.classList.add('up'); requestAnimationFrame(loop);
  await nearby();
})().catch((e) => { console.error(e); const b = $('#boot'); if (b) b.textContent = 'Could not load. Check your connection and reload.'; });

window.__sky = { game, audio, gfx, SONGS, play, show }; // handy in the console
