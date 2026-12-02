// The device-voice player for the static build of /sutra (no server: speechSynthesis, one utterance per beat).
// scripts/build-static.mjs swaps it for the worker's VOICEVOX player in src/pages/sutra.html.
{
const $ = (id) => document.getElementById(id);
const jaVoice = () => (window.speechSynthesis ? speechSynthesis.getVoices().find((v) => /^ja/i.test(v.lang)) : null);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
                set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let active = 0, data = null, sutra = null, run = 0, voiceOk = false, ctx = null;
const cache = new Map();

function toggle(id, cls, on) {
  const b = $(id);
  const set = (v) => { b.setAttribute('aria-pressed', String(v)); if (cls) document.body.classList.toggle(cls, cls.startsWith('hide') ? !v : v); };
  set(on);
  b.onclick = () => set(b.getAttribute('aria-pressed') !== 'true');
}
const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';

function units(line) {
  const cp = line.chars.split('/'), op = line.on.split('/');
  return cp.map((p, i) => p.split('|').map((ch, j) => ({ ch, on: op[i].split('|')[j] })));
}

function render() {
  $('ttl').textContent = sutra.title;
  $('note').textContent = `${sutra.name} · ${sutra.titleOn} · ${sutra.note}`;
  $('lines').innerHTML = sutra.lines.map((line, i) => {
    const chant = units(line).map((ph) => '<span class="ph">' + ph.map((u) =>
      `<ruby class="c"><span class="k">${esc(u.ch)}</span><rt>${esc(u.on)}</rt></ruby>`).join('') + '</span>').join('');
    return `<div class="line" id="l${i}"><div class="ctl"><button data-play="${i}" aria-label="Chant line ${i + 1}">▶</button>` +
      `<button data-loop="${i}" aria-label="Loop line ${i + 1}">↻</button>` +
      `<button data-kun="${i}" aria-label="Speak the kun reading of line ${i + 1}" title="Speak the 訓読み as natural Japanese">訓▶</button>` +
      `<button data-en="${i}" aria-label="Show English for line ${i + 1}" aria-pressed="false">EN</button></div><div><div class="chant">${chant}</div>` +
      `<div class="kun">${esc(line.kun)}</div><div class="kk">${esc(line.kunKana)}</div><div class="en" lang="en">${esc(line.en || '')}</div></div></div>`;
  }).join('');
  const done = store.get('done:' + sutra.id, {});
  sutra.lines.forEach((_, i) => { if (done[i]) $('l' + i).title = `Chanted ${done[i]} times`; });
  SutraUI.decorate(sutra);
}

function audioCtx() { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); return ctx; }
function mokugyo(at) {
  const a = audioCtx(), o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(820, at); o.frequency.exponentialRampToValueAtTime(420, at + 0.08);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.6, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  o.connect(g).connect(a.destination); o.start(at); o.stop(at + 0.14);
}

// Browser voice (no server in an artifact): one short utterance per character, fired on its beat.
function sayAt(text, atMs, rate) {
  const v = jaVoice(); if (!v) return;
  setTimeout(() => { const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = rate; u.pitch = 0.6; speechSynthesis.cancel(); speechSynthesis.speak(u); }, Math.max(0, atMs));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function playLine(i, token) {
  const bpm = Number($('bpm').value), beat = 60 / bpm, a = audioCtx();
  await a.resume();
  document.querySelectorAll('.line.now').forEach((e) => e.classList.remove('now'));
  const el = $('l' + i); el.classList.add('now'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  if (token !== run) return;
  const t0 = a.currentTime + 0.15, voice = pressed('t-voice') && voiceOk, rate = Math.min(2, Math.max(0.6, bpm / 70));
  const cells = [...el.querySelectorAll('.c')], phs = units(sutra.lines[i]);
  let k = 0, t = t0;
  const plan = [];
  phs.forEach((ph, p) => { ph.forEach(() => { plan.push([cells[k++], t]); t += beat; }); if (p < phs.length - 1) t += beat; });
  if (pressed('t-moku')) plan.forEach(([, at]) => mokugyo(at));
  if (voice) { const ons = phs.flat().map((u) => u.on); plan.forEach(([, at], n) => sayAt(ons[n], (at - a.currentTime) * 1000, rate)); }
  for (const [cell, at] of plan) {
    await sleep(Math.max(0, (at - a.currentTime) * 1000));
    if (token !== run) return;
    cells.forEach((c) => c.classList.remove('on')); cell.classList.add('on');
  }
  await sleep(beat * 1000);
  cells.forEach((c) => c.classList.remove('on'));
  const done = store.get('done:' + sutra.id, {}); done[i] = (done[i] || 0) + 1; store.set('done:' + sutra.id, done);
  if (pressed('t-shadow') && token === run) { $('status').textContent = 'your turn'; await sleep((t - t0) * 1000); $('status').textContent = voiceOk ? 'voice ready' : 'beat only'; }
}

// Spoken comprehension: the yomikudashi as natural Japanese (word voice, normal intonation), not the chant.
function speakKun(i) {
  run++; const line = sutra.lines[i], v = jaVoice();
  if (!v) { $('status').textContent = 'no Japanese voice in this browser: beat only'; return; }
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(line.kunKana || line.kun); u.voice = v; u.lang = v.lang; u.rate = 0.95; speechSynthesis.speak(u);
}

async function playFrom(i, loop) {
  const token = ++run; active = token;
  try { do { for (let j = i; j < (loop ? i + 1 : sutra.lines.length); j++) { await playLine(j, token); if (token !== run) return; } } while (loop && token === run); }
  finally { if (active === token) active = 0; }
}

function pick(id) {
  run++; sutra = data.sutras.find((s) => s.id === id) || data.sutras[0];
  $('pick').value = sutra.id; store.set('sutra', sutra.id); render();
}

function checkVoice() {
  const set = () => { voiceOk = !!jaVoice(); $('status').textContent = voiceOk ? 'voice ready (this device\'s Japanese voice)' : 'beat only: this device has no Japanese voice'; };
  set(); if (window.speechSynthesis) speechSynthesis.onvoiceschanged = set;
}

async function start() {
  data = JSON.parse(document.getElementById('sutras').textContent);
  SutraUI.init({ kanji: JSON.parse(document.getElementById('kanji').textContent), comm: JSON.parse(document.getElementById('commentary').textContent), zen: JSON.parse(document.getElementById('zenjson').textContent), sa: JSON.parse(document.getElementById('sajson').textContent), strokes: JSON.parse(document.getElementById('strokes').textContent), store, pick: (id) => pick(id), chant: (i) => playFrom(i, false), stop: () => { run++; active = 0; if (window.speechSynthesis) speechSynthesis.cancel(); document.querySelectorAll('.c.on').forEach((c) => c.classList.remove('on')); }, playing: () => active !== 0 && active === run });
  $('pick').innerHTML = data.sutras.map((s) => `<option value="${esc(s.id)}">${esc(s.title)} · ${esc(s.name)}</option>`).join('');
  $('pick').onchange = (e) => pick(e.target.value);
  toggle('t-moku', null, true); toggle('t-voice', null, true); toggle('t-shadow', null, false);
  toggle('t-on', 'hide-on', true); toggle('t-kun', 'hide-kun', true); toggle('t-kk', 'hide-kk', false); toggle('t-recall', 'recall', false); toggle('t-en', 'all-en', false);
  $('bpm').value = store.get('bpm', 80); $('bpmv').textContent = $('bpm').value;
  $('bpm').oninput = (e) => { $('bpmv').textContent = e.target.value; store.set('bpm', Number(e.target.value)); };
  $('all').onclick = () => playFrom(0, false);
  $('stop').onclick = () => { run++; if (window.speechSynthesis) speechSynthesis.cancel(); document.querySelectorAll('.c.on').forEach((c) => c.classList.remove('on')); };
  $('lines').onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.play) playFrom(Number(b.dataset.play), false); if (b.dataset.loop) playFrom(Number(b.dataset.loop), true);
    if (b.dataset.kun) speakKun(Number(b.dataset.kun));
    if (b.dataset.en) { const el = $('l' + b.dataset.en), on = !el.classList.contains('show-en'); el.classList.toggle('show-en', on); b.setAttribute('aria-pressed', String(on)); } };
  pick(store.get('sutra', 'heart'));
  checkVoice();
}
start();
}
