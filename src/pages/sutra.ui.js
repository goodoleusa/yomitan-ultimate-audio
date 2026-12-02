/* sutra.ui.js: what the reader does with the text, shared by the worker page and the static page (one source).
   Tap a character for its readings (bundled KANJIDIC2, no outside call), per-school commentaries under each passage (collapsed),
   a sources list, and navigation that never strands the reader: every passage, character and commentary has a stable anchor,
   the URL follows the reader so Back and Forward work, previous/next stay on screen, the last position is remembered.
   Meditate space: #zen (current passage), #zen.heart.p3 (that passage), #zen.heart.p3.c7 (its character popup). Bell, mala, play/pause live there.
   Anchors:  #heart.p3   line 3        #heart.p3.c7   its 7th character (opens the popup)
             #heart.s1   passage 1     #heart.s1-soto   that passage's Sōtō commentary (opens it)   #p3 = line 3 of the open sutra */
(function () {
  const UI = (window.SutraUI = {});
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SA_HASH = /^#(sanskrit|sa\.([a-z0-9-]+(?:\.v(?:\d+|iti))?))$/;   // #sa.adya (a full text), #sa.kali.v12 (its verse on the practice board)
  const lic = (s) => (s.license ? '、' + (s.licenseUrl ? `<a href="${esc(s.licenseUrl)}" rel="noopener">${esc(s.license)}</a>` : esc(s.license)) : '');   // a source's licence, linked
  const HASH = /^#(?:([a-z0-9-]+)\.)?(?:p(\d+)(?:\.c(\d+))?|s(\d+)(?:-([a-z]+))?)$/;
  let ctx = null, sutra = null, curP = 0, quiet = false, first = true, after = null, zenOn = false;

  const hashOf = (o) => '#' + (zenOn ? 'zen.' : '') + sutra.id + (o.c != null ? `.p${o.p}.c${o.c}` : o.school ? `.s${o.s}-${o.school}` : o.s != null ? `.s${o.s}` : `.p${o.p}`);
  const go = (h, how) => { if (location.hash === h) return; history.pushState(null, '', h); if (how !== 'quiet') route(); };

  // ─── CHUNK: popup ───────────────────────────────────────────────────────────────────────────────────────────────
  function cells(i) { return [...document.querySelectorAll('#l' + i + ' .c')]; }
  function chip(ch, on, k, i) { return `<button class="chip" data-go="${esc(hashOf({ p: i, c: k }))}" aria-label="${esc(ch)} ${esc(on)}">${esc(ch)}<small>${esc(on)}</small></button>`; }

  function openPop(p, k) {
    const line = sutra.lines[p], cs = cells(p), cell = cs[k];
    if (!cell) return;
    const ch = cell.querySelector('.k').textContent, on = cell.querySelector('rt').textContent, e = ctx.kanji.chars[ch];
    const phrase = cell.closest('.ph'), inPhrase = [...phrase.querySelectorAll('.c')].map((c) => cs.indexOf(c));
    const row = (label, v) => (v && v.length ? `<dt>${label}</dt><dd>${v.map(esc).join('、')}</dd>` : '');
    $('pop').innerHTML = `<button class="pclose" aria-label="Close">✕</button><div class="pch" lang="ja">${esc(ch)}</div>` +
      `<dl><dt>この経での読み · chanted</dt><dd><b>${esc(on)}</b></dd>${e ? row('音読み · on', e.on) + row('訓読み · kun', e.kun) + row(e.mSrc === 'page' ? '意味 · meaning (this page, not KANJIDIC2)' : '意味 · meaning', e.m) : '<dt>読み</dt><dd>辞書にありません</dd>'}</dl>` +
      `<p class="pctx"><b>この行 · in this line</b><br><span lang="ja">${esc(line.kun)}</span><br><span lang="en">${esc(line.en || '')}</span></p>` +
      `<p class="pw">${inPhrase.map((j) => chip(cs[j].querySelector('.k').textContent, cs[j].querySelector('rt').textContent, j, p)).join('')}</p>` +
      `<p><a href="${esc(hashOf({ p }))}" data-go="${esc(hashOf({ p }))}">この行へ戻る · back to this line</a></p>` +
      `<p class="src">${e ? `読みと意味: <a href="${esc(ctx.kanji.credit.url)}" rel="noopener">${esc(ctx.kanji.credit.name)}</a> (${esc(ctx.kanji.credit.holder)}, ${esc(ctx.kanji.credit.license)})` : ''}</p>`;
    $('pop').hidden = false;
    document.querySelectorAll('.c.sel').forEach((c) => c.classList.remove('sel'));
    cell.classList.add('sel');
    $('pop').querySelector('.pclose').focus({ preventScroll: true });
  }
  function closePop() {
    if ($('pop').hidden) return false;
    $('pop').hidden = true;
    document.querySelectorAll('.c.sel').forEach((c) => c.classList.remove('sel'));
    return true;
  }
  // ─── END CHUNK: popup ───────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: commentary ──────────────────────────────────────────────────────────────────────────────────────────
  const cite = (src, q) => { const s = ctx.comm.sources[src], at = q && q.chapter ? `「${esc(q.chapter)}」${q.loc ? '、' + esc(q.loc) : ''}、` : '';
    return `<cite>— ${s.classical ? esc(s.author) + '『' + esc(s.title) + '』' + at + `<a href="${esc(s.url)}" rel="noopener">${esc(s.site)}</a>` : `<a href="${esc(s.url)}" rel="noopener">${esc(s.site)}「${esc(s.title)}」</a>、${esc(s.author)}`}${s.year ? '、' + esc(s.year) : ''}、閲覧 ${esc(s.accessed)}</cite>`; };
  const quote = (q) => `<blockquote lang="ja"${ctx.comm.sources[q.source].classical ? ' class="classical"' : ''}>「${esc(q.text)}」</blockquote>${cite(q.source, q)}${q.note ? `<p class="fine">${esc(q.note)}</p>` : ''}`;

  function schoolBlock(sid, n, sch, sec, spec) {
    const quotes = (sec.q && sec.q[sch.id]) || [], ptr = (ctx.comm.pointers[sid] || {})[sch.id];
    const old = quotes.filter((q) => ctx.comm.sources[q.source].classical).length, modern = quotes.length - old;
    const body = quotes.length ? quotes.map(quote).join('') + (old ? `<p class="fine">${esc(ctx.comm.classicalNote)}</p>` : '') + (modern ? '<p class="fine">現代のページからの短い引用です。全文はリンク先をご覧ください。</p>' : '')
      : `<p class="missing">${esc(ctx.comm.missing)}</p>`;
    const tag = quotes.length ? '引用あり' : '未収録';
    return `<details class="sch${quotes.length ? ' has' : ''}" id="${esc(sid)}.s${n}-${sch.id}" data-s="${n}" data-school="${sch.id}"><summary>${esc(sch.ja)} <span class="en-n">${esc(sch.en)}</span> <span class="tag">${tag}</span></summary>${body}${ptr ? `<p class="fine">${esc(ptr)}</p>` : ''}</details>`;
  }

  function commentaryHtml(sec, n) {
    const sid = sutra.id, refs = (sec.refs || []).length ? `<details class="sch has" id="${esc(sid)}.s${n}-ref" data-s="${n}" data-school="ref"><summary>関連資料 <span class="en-n">Related reading</span> <span class="tag">引用あり</span></summary>${sec.refs.map(quote).join('')}</details>` : '';
    return `<section class="comm" id="${esc(sid)}.s${n}" aria-label="Commentaries: ${esc(sec.title)}"><h3>${esc(sec.title)} <small>解説 · commentaries by school</small></h3>` +
      ctx.comm.schools.map((s) => schoolBlock(sid, n, s, sec)).join('') + refs + saPassageBlock(sid, n) + `</section>`;
  }

  function bibliography() {
    const c = ctx.comm, by = {};
    const add = (k, o) => (by[k] = by[k] || []).push(o);
    for (const [id, s] of Object.entries(c.sources)) add(s.school, { ...s, id });
    for (const f of c.further) add(f.school, f);
    for (const [id, s2] of Object.entries(ctx.sa.sources)) add('sa', { ...s2, id });
    const name = (k) => (k === 'sa' ? '梵語 · Sanskrit (secondary)' : k === 'ref' ? '関連資料 · Related reading' : c.schools.find((s) => s.id === k).ja + ' ' + c.schools.find((s) => s.id === k).en);
    const order = [...c.schools.map((s) => s.id), 'ref', 'sa'].filter((k) => by[k]);
    const item = (s) => `<li>${esc(s.author)}「${esc(s.title)}」${esc(s.site)}${s.year ? '、' + esc(s.year) : ''}${s.url ? `。<a href="${esc(s.url)}" rel="noopener">${esc(s.url)}</a>（閲覧 ${esc(s.accessed)}）` : '。'}${s.license ? ` <small>ライセンス · licence: ${lic(s).slice(1)}</small>` : ''}${s.note ? ` <small>${esc(s.note)}</small>` : ''}</li>`;
    const k = ctx.kanji.credit;
    return `<section id="bibliography" class="biblio"><h2>出典・参考文献 <small>Sources</small></h2>` + order.map((key) => `<h3>${esc(name(key))}</h3><ul>${by[key].map(item).join('')}</ul>`).join('') +
      `<h3>辞書 · Dictionary</h3><ul><li><a href="${esc(k.url)}" rel="noopener">${esc(k.name)}</a>, ${esc(k.holder)}, <a href="${esc(k.licenseUrl)}" rel="noopener">${esc(k.license)}</a>。${esc(k.note)}</li></ul>` +
      `<h3>経文 · Sutra texts</h3><ul><li>経文と訓読は数百年前の公有の文献です。英訳は本ページのために書き下ろしたものです。</li></ul>` +
      `<h3>未収録 · Not sourced</h3><ul>${(c.notSourced || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
  }
  // ─── END CHUNK: commentary ──────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: route ───────────────────────────────────────────────────────────────────────────────────────────────
  function mark(p) {
    curP = p;
    document.querySelectorAll('.line.here').forEach((l) => l.classList.remove('here'));
    const l = $('l' + p); if (l) l.classList.add('here');
    $('pn-at').textContent = `${p + 1} / ${sutra.lines.length}`;
    if (zenOn) zenText(p);
  }
  const bring = (el, smooth) => el && el.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });

  function route() {
    let h = decodeURIComponent(location.hash || ''), z = false;
    if (/^#zen(\.|$)/.test(h)) { z = true; h = h.replace(/^#zen\.?/, '#'); if (h === '#') h = '#p' + curP; }
    setZen(z);
    const kk = SK_HASH.exec(h); setShakyo(!!kk);
    if (kk) {
      closePop(); const sid = kk[1] || sutra.id;
      if (sid !== sutra.id) { if (!ctx.comm.sutras[sid]) return; after = location.hash; ctx.pick(sid); return; }
      skOpen(kk[2] != null ? +kk[2] : null); return;
    }
    const sm = SA_HASH.exec(h); if (sm) { closePop(); saOpen(sm[2]); ctx.store.set('pos', location.hash); return; }
    const m = HASH.exec(h);
    if (!m) { closePop(); return; }
    const sid = m[1] || sutra.id;
    if (sid !== sutra.id) {
      if (!ctx.comm.sutras[sid]) return;
      after = location.hash; ctx.pick(sid); return;            // pick() re-renders and decorate() calls route() again
    }
    const store = ctx.store; if (!z) store.set('pos', location.hash);
    if (m[2] != null) {
      const p = Math.min(+m[2], sutra.lines.length - 1); mark(p);
      if (m[3] != null) { openPop(p, +m[3]); return; }
      closePop(); if (!quiet && !z) bring($('l' + p), true);
    } else if (m[4] != null) {
      closePop();
      const sec = ctx.comm.sutras[sid].sections[+m[4]]; if (!sec) return;
      mark(sec.from);
      if (m[5]) { const d = $(`${sid}.s${m[4]}-${m[5]}`); if (d) { quiet = true; d.open = true; quiet = false; bring(d, true); } } else bring($(`${sid}.s${m[4]}`), true);
    }
  }

  function step(d) {
    const p = Math.max(0, Math.min(sutra.lines.length - 1, curP + d));
    closePop(); go(hashOf({ p }), 'quiet'); mark(p); bring($('l' + p), true); ctx.store.set('pos', location.hash);
  }
  // ─── END CHUNK: route ───────────────────────────────────────────────────────────────────────────────────────────


  // ─── CHUNK: zen ─────────────────────────────────────────────────────────────────────────────────────────────────
  // The meditate space: one passage in the quiet foreground, a room receding into an alcove behind it, a mala to count on, a bell.
  const BEADS = 108, LONG_MS = 900;
  const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let audio = null, lastBell = -1, malaSound = false, pressTimer = 0, longDone = false, doneTimer = 0;
  const mala = () => { const m = ctx.store.get('mala', { n: 0 }); return { n: Math.max(0, Math.floor(+m.n || 0)) }; };
  const ac = () => { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); return audio; };

  // A temple bell from WebAudio: a few inharmonic partials with long, separate decays (no fetched audio; only ever called from a tap).
  function bell(gain, tail) {
    const a = ac(), t = a.currentTime, out = a.createGain();
    out.gain.value = gain; out.connect(a.destination);
    [[1, 1, 1], [2.01, 0.55, 0.7], [2.76, 0.4, 0.55], [4.07, 0.22, 0.4], [5.43, 0.14, 0.3], [6.8, 0.08, 0.2]].forEach(([r, amp, dec]) => {
      const o = a.createOscillator(), g = a.createGain(), d = tail * dec;
      o.type = 'sine'; o.frequency.value = 196 * r;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
    });
  }

  function zenText(p) {
    const line = sutra.lines[p], units = line.chars.split('/'), ons = line.on.split('/');
    let k = 0;
    const chant = units.map((ph, i) => '<span class="zph">' + ph.split('|').map((ch, j) => `<ruby><button class="zc" data-p="${p}" data-c="${k++}" aria-label="${esc(ch)} readings"><span class="zk">${esc(ch)}</span></button><rt>${esc(ons[i].split('|')[j])}</rt></ruby>`).join('') + '</span>').join('');
    $('zen-text').innerHTML = `<div class="zchant" lang="ja">${chant}</div>`;
    $('zen-tr').innerHTML = `<span lang="en">${esc(line.en || '')}</span>`;
    $('zen-text').classList.remove('bloom'); void $('zen-text').offsetWidth; $('zen-text').classList.add('bloom');
    $('zen-at').textContent = `${sutra.title} ${p + 1} / ${sutra.lines.length}`;
  }

  function paintMala() {
    const n = mala().n, bead = n % BEADS, rounds = Math.floor(n / BEADS);
    document.querySelectorAll('#mala .bd').forEach((b, i) => b.classList.toggle('lit', i < bead));
    $('mcount').innerHTML = `<b>${bead}</b><small>/ ${BEADS}</small>`;
    $('mrounds').textContent = `${n} verses · ${rounds} ${rounds === 1 ? 'round' : 'rounds'}`;
    $('mala').setAttribute('aria-label', `Mala: tap to count one verse. ${bead} of ${BEADS}, ${rounds} rounds.`);
  }
  function tapBead() {
    const m = mala(); m.n += 1; ctx.store.set('mala', m);
    paintMala();
    if (m.n % BEADS === 0) {                                   // the guru bead: a round is complete
      const el = $('mala'); el.classList.add('round'); clearTimeout(doneTimer); doneTimer = setTimeout(() => el.classList.remove('round'), 1800);
      $('zen-live').textContent = `Round ${m.n / BEADS} complete`;
      try { if (navigator.vibrate) navigator.vibrate([40, 60, 40]); } catch (_) { /* no haptics here: the glow is the cue */ }
      if (malaSound) bell(0.12, 3.5);
    } else if (malaSound) bell(0.03, 0.5);
  }
  function resetMala() { ctx.store.set('mala', { n: 0 }); paintMala(); $('zen-live').textContent = 'Counter reset'; }

  function ringBell() {
    const n = sutra.lines.length;
    let p = Math.floor(Math.random() * n);
    if (n > 1) while (p === curP || (n > 2 && p === lastBell)) p = Math.floor(Math.random() * n);   // never the passage already open, nor the last one rung
    lastBell = p; ctx.store.set('bell', p); $('zen').classList.toggle('alt');
    bell(0.22, 9);
    const b = $('z-bell'); b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring');
    setTimeout(() => { if (zenOn) go('#zen.' + sutra.id + '.p' + p); }, still() ? 700 : 1600);
  }

  function setZen(on) {
    if (on === zenOn) return;
    zenOn = on; document.body.classList.toggle('zen-on', on); $('zen').hidden = !on;
    if (on) { zenText(curP); paintMala(); $('zen').classList.remove('arrive'); void $('zen').offsetWidth; $('zen').classList.add('arrive'); }
    else if (ctx.playing && ctx.playing()) ctx.stop();
  }

  function zenBuild() {
    const img = (ctx.zen.images || []).map((i, k) => `<img class="zbg zbg${k}" src="${esc(i.src)}" alt="" aria-hidden="true">`).join('');
    const beads = Array.from({ length: BEADS }, (_, i) => { const a = (-90 + (i + 1) * 360 / (BEADS + 1)) * Math.PI / 180; return `<circle class="bd" cx="${(100 + 86 * Math.cos(a)).toFixed(2)}" cy="${(100 + 86 * Math.sin(a)).toFixed(2)}" r="2.3"/>`; }).join('');
    const credit = (ctx.zen.images || []).map((i) => `<a href="${esc(i.sourceUrl)}" rel="noopener">${esc(i.title)}</a>, ${esc(i.author)}, <a href="${esc(i.licenseUrl)}" rel="noopener">${esc(i.license)}</a>`).join(' · ');
    document.body.insertAdjacentHTML('beforeend',
      `<div id="zen" class="zen" role="region" aria-label="Meditate" hidden><div class="zlayers" aria-hidden="true">${img}<div class="zlattice"></div><div class="zwash"></div></div>` +
      '<div class="zdoors" aria-hidden="true"><i></i><i></i></div>' +
      '<button id="zen-exit" class="zx" aria-label="Leave the meditate space">×</button>' +
      '<div id="zen-text" class="ztext" aria-live="polite"></div><p id="zen-tr" class="zen-en"></p><p id="zen-at" class="zat"></p>' +
      '<div class="ztools"><button id="z-play" aria-label="Play or pause the chant">▶</button><button id="z-bell" aria-label="Strike the bell">鐘 bell</button><button id="z-sound" aria-pressed="false" aria-label="Sound for the mala">音 off</button><button id="z-reset" aria-label="Reset the counter">戻</button></div>' +
      `<button id="mala" class="mala" aria-label="Mala"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="mring" cx="100" cy="100" r="86"/>${beads}<circle class="guru" cx="100" cy="11" r="6"/><path class="tassel" d="M100 17v16"/></svg><span id="mcount"></span></button>` +
      '<p id="mrounds" class="mrounds"></p><p id="zen-live" class="sr" aria-live="polite"></p>' +
      `<p class="zcredit">Photographs: ${credit}. <a href="#bibliography" data-go="#bibliography">All credits</a></p></div>`);
    const m = $('mala');
    m.addEventListener('pointerdown', () => { longDone = false; clearTimeout(pressTimer); pressTimer = setTimeout(() => { longDone = true; resetMala(); }, LONG_MS); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => m.addEventListener(ev, () => clearTimeout(pressTimer)));
    m.addEventListener('click', () => { if (longDone) { longDone = false; return; } tapBead(); });
    m.addEventListener('contextmenu', (e) => e.preventDefault());
    $('z-bell').onclick = ringBell;
    $('z-sound').onclick = () => { malaSound = !malaSound; $('z-sound').setAttribute('aria-pressed', String(malaSound)); $('z-sound').textContent = malaSound ? '音 on' : '音 off'; if (malaSound) bell(0.03, 0.5); };
    let armed = 0;
    $('z-reset').onclick = () => { if (armed) { armed = 0; $('z-reset').textContent = '戻'; resetMala(); } else { armed = 1; $('z-reset').textContent = 'reset? tap again'; setTimeout(() => { armed = 0; $('z-reset').textContent = '戻'; }, 2500); } };
    $('z-play').onclick = () => { if (ctx.playing()) { ctx.stop(); $('z-play').textContent = '▶'; } else { ctx.chant(curP); $('z-play').textContent = '❚❚'; const t = setInterval(() => { if (!ctx.playing()) { clearInterval(t); $('z-play').textContent = '▶'; } }, 700); } };
    $('zen-exit').onclick = () => go(`#${sutra.id}.p${curP}`);
    $('zen').addEventListener('click', (e) => { const c = e.target.closest('.zc'); if (c) go(hashOf({ p: +c.dataset.p, c: +c.dataset.c })); });
    document.querySelector('header .row').insertAdjacentHTML('beforeend', '<button id="zen-open" aria-label="Open the meditate space">坐 Meditate</button>');
    $('zen-open').onclick = () => go('#zen.' + sutra.id + '.p' + curP);
  }
  // ─── END CHUNK: zen ─────────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: shakyo ──────────────────────────────────────────────────────────────────────────────────────────────
  // 写経: trace each character over a faint model, stroke by stroke in order (shakyo.js judges). Finger, stylus or mouse.
  // Ink is kept after every accepted stroke in this browser only (localStorage 'shakyo:<sutra>'); the finished sheet saves as an SVG file.
  // Anchors: #shakyo.heart (where you left off)   #shakyo.heart.c12 (its 13th character)
  const SK = () => window.SutraShakyo, SK_HASH = /^#shakyo(?:\.([a-z0-9-]+))?(?:\.c(\d+))?$/, SVGNS = 'http://www.w3.org/2000/svg';
  let skOn = false, skI = 0, skInk = [], skHint = false, skDraw = null, skChars = [], skPen = false, skFlash = 0;
  const skKey = () => 'shakyo:' + sutra.id;
  const skProg = () => SK().clean(ctx.store.get(skKey(), {}), skChars.length);
  const skStrokes = () => (ctx.strokes.chars || {})[skChars[skI].ch] || null;
  const skSay = (t) => { $('sk-say').textContent = t; };
  const skPts = (pts) => pts.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
  const skEl = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  function skPaint() {
    const s = skStrokes(), ch = skChars[skI].ch, n = skInk.length, model = $('sk-model'), ink = $('sk-ink');
    model.innerHTML = s ? s.map((d, k) => `<path d="${esc(d)}" class="${k < n ? 'done' : ''}"/>`).join('') : `<text x="54.5" y="58" class="sk-glyph">${esc(ch)}</text>`;
    ink.innerHTML = skInk.map((p) => `<polyline points="${esc(p)}"/>`).join('');
    skHintPaint(skHint || Date.now() < skFlash);
    const prog = skProg(), sum = SK().summary(skChars, prog), line = sutra.lines[skChars[skI].p];
    const on = line.on.split('/').flatMap((x) => x.split('|'))[skChars[skI].c];
    $('sk-at').textContent = `${sutra.title} · ${skI + 1} / ${skChars.length} · ${sum.done} traced`;
    $('sk-ch').innerHTML = `<span lang="ja">${esc(ch)}</span> <small>${esc(on)}</small> <small>${s ? `${Math.min(n, s.length)} / ${s.length} strokes` : 'no stroke data: trace freely, then 済 done'}</small>`;
    $('sk-col').innerHTML = SK().column(skI, skChars.length).map((i) => `<span class="${i === skI ? 'cur' : ''}${prog.done[i] ? ' done' : ''}">${esc(skChars[i].ch)}</span>`).join('');
    $('sk-free').hidden = !!s; $('sk-svg').setAttribute('aria-label', `Trace ${ch}, stroke ${n + 1}`);
  }

  function skHintPaint(show) {
    const g = $('sk-hint'), s = skStrokes(), n = skInk.length; g.innerHTML = '';
    if (!show || !s || n >= s.length) return;
    const p0 = SK().parse(s[n])[0];
    g.append(skEl('path', { d: s[n], class: 'sk-next', pathLength: '1' }), skEl('circle', { cx: p0[0], cy: p0[1], r: 3.2, class: 'sk-start' }));
    const t = skEl('text', { x: p0[0] + 4.5, y: p0[1] - 3.5, class: 'sk-num' }); t.textContent = String(n + 1); g.append(t);
  }

  function skShow(i) {
    skI = Math.max(0, Math.min(skChars.length - 1, i)); skDraw = null;
    const prog = skProg(); prog.at = skI; ctx.store.set(skKey(), prog);
    skInk = (prog.ink[skI] || []).slice(); skPaint();
    const h = `#shakyo.${sutra.id}.c${skI}`; if (location.hash !== h) history.replaceState(null, '', h);
  }

  function skKeep(done) {
    const prog = skProg(); prog.ink[skI] = skInk.slice(); if (done) prog.done[skI] = 1; else delete prog.done[skI];
    if (!skInk.length) delete prog.ink[skI];
    const sum = SK().summary(skChars, prog);
    if (sum.complete && !prog.finished) prog.finished = today();
    ctx.store.set(skKey(), prog); return sum;
  }

  function skEnd() {
    const d = skDraw; skDraw = null; if (!d) return;
    const s = skStrokes(), r = SK().trace({ n: skInk.length }, d.pts, s), v = r.verdict;
    if (v.kind === 'ok' || v.kind === 'free') {
      skInk.push(SK().pack(d.pts));
      const sum = skKeep(v.done); skPaint();
      skSay(v.kind === 'free' ? 'Kept. Tap 済 when the character is done.' : v.done ? '✓' : `Stroke ${v.stroke + 2}${v.rev ? ' · that one ran the other way' : ''}`);
      if (v.done) { if (sum.complete) { skSay('The sheet is complete. 清書 shows it.'); setTimeout(skSheet, 600); } else setTimeout(() => skOn && skShow(skNextOpen()), 450); }
      return;
    }
    d.el.classList.add('miss'); setTimeout(() => d.el.remove(), 700);
    skSay(v.kind === 'order' ? `That is stroke ${v.other + 1}; stroke ${v.stroke + 1} comes first.` : `Stroke ${v.stroke + 1}: start at the dot and follow the faint line.`);
    skFlash = Date.now() + 1800; skHintPaint(true); setTimeout(() => { if (!skHint && Date.now() >= skFlash) skHintPaint(false); }, 1850);
  }
  const skNextOpen = () => { const prog = skProg(); for (let k = 1; k <= skChars.length; k++) { const j = (skI + k) % skChars.length; if (!prog.done[j]) return j; } return skI; };

  function skPointer(svg) {
    const pt = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * SK().GRID, (e.clientY - r.top) / r.height * SK().GRID]; };
    svg.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'pen') skPen = true;
      if (skDraw || e.button > 0 || (skPen && e.pointerType === 'touch')) return;   // one stroke at a time; with a stylus, a resting palm draws nothing
      e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer: capture is a nicety */ }
      const el = skEl('polyline', { class: 'live' }); $('sk-ink').append(el);
      skDraw = { id: e.pointerId, pts: [pt(e)], el }; el.setAttribute('points', skPts(skDraw.pts));
    });
    svg.addEventListener('pointermove', (e) => {
      if (!skDraw || e.pointerId !== skDraw.id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const ev of evs.length ? evs : [e]) skDraw.pts.push(pt(ev));
      skDraw.el.setAttribute('points', skPts(skDraw.pts));
    });
    svg.addEventListener('pointerup', (e) => { if (skDraw && e.pointerId === skDraw.id) skEnd(); });
    svg.addEventListener('pointercancel', () => { if (skDraw) { skDraw.el.remove(); skDraw = null; } });
  }

  function skSheet() {
    const prog = skProg(), svg = SK().sheetSvg(sutra, skChars, prog, prog.finished || '');
    $('sk-sheet-view').innerHTML = svg; $('sk-sheet').hidden = false; $('sk-work').hidden = true;
    const sum = SK().summary(skChars, prog);
    $('sk-sheet-at').textContent = prog.finished ? `Finished ${prog.finished} · kept in this browser` : `${sum.done} of ${sum.total} traced · the rest stays blank paper`;
  }
  function skSaveFile() {
    const prog = skProg(), blob = new Blob([SK().sheetSvg(sutra, skChars, prog, prog.finished || '')], { type: 'image/svg+xml' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `shakyo-${sutra.id}-${prog.finished || today()}.svg`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function setShakyo(on) {
    if (on === skOn) return;
    skOn = on; document.body.classList.toggle('sk-on', on); $('shakyo').hidden = !on; skDraw = null;
    if (on) { $('sk-sheet').hidden = true; $('sk-work').hidden = false; }
  }
  function skOpen(i) { skChars = SK().charsOf(sutra); setShakyo(true); skShow(i != null ? i : skProg().at); }

  function skBuild() {
    const grid = '<line x1="54.5" y1="2" x2="54.5" y2="107"/><line x1="2" y1="54.5" x2="107" y2="54.5"/><rect x="1" y="1" width="107" height="107" rx="2"/>';
    document.body.insertAdjacentHTML('beforeend',
      '<div id="shakyo" class="sk" role="region" aria-label="Shakyo: trace the sutra" hidden><button id="sk-exit" class="zx" aria-label="Leave shakyo">×</button>' +
      '<p id="sk-at" class="zat"></p><div id="sk-work" class="sk-work"><div class="sk-main"><div id="sk-col" class="sk-col" aria-hidden="true"></div>' +
      `<svg id="sk-svg" class="sk-paper" viewBox="0 0 109 109" role="img"><g class="sk-grid">${grid}</g><g id="sk-model" class="sk-model"></g><g id="sk-hint"></g><g id="sk-ink" class="sk-ink"></g></svg></div>` +
      '<p id="sk-ch" class="sk-ch"></p><p id="sk-say" class="sk-say" aria-live="polite"></p>' +
      '<div class="ztools"><button id="sk-prev" aria-label="Previous character">‹ 前</button><button id="sk-hint-b" aria-pressed="false">筆順 hint</button><button id="sk-undo" aria-label="Undo the last stroke">戻 undo</button>' +
      '<button id="sk-clear" aria-label="Clear this character">消 clear</button><button id="sk-free" hidden>済 done</button><button id="sk-next" aria-label="Next character">次 ›</button><button id="sk-sheet-b">清書 sheet</button></div></div>' +
      '<div id="sk-sheet" class="sk-sheet" hidden><div id="sk-sheet-view" class="sk-sheet-view"></div><p id="sk-sheet-at" class="zat"></p>' +
      '<div class="ztools"><button id="sk-back">‹ trace</button><button id="sk-save" class="primary">Save sheet (SVG)</button><button id="sk-new">New sheet</button></div></div></div>');
    skPointer($('sk-svg'));
    $('sk-exit').onclick = () => go(`#${sutra.id}.p${skChars[skI] ? skChars[skI].p : curP}`);
    $('sk-prev').onclick = () => skShow(skI - 1); $('sk-next').onclick = () => skShow(skI + 1);
    $('sk-hint-b').onclick = () => { skHint = !skHint; $('sk-hint-b').setAttribute('aria-pressed', String(skHint)); skHintPaint(skHint); };
    $('sk-undo').onclick = () => { if (!skInk.length) return; skInk.pop(); skKeep(false); skPaint(); };
    $('sk-clear').onclick = () => { skInk = []; skKeep(false); skPaint(); skSay('Cleared.'); };
    $('sk-free').onclick = () => { if (!skInk.length) return skSay('Trace the character first.'); const sum = skKeep(true); if (sum.complete) skSheet(); else skShow(skNextOpen()); };
    $('sk-sheet-b').onclick = skSheet; $('sk-back').onclick = () => { $('sk-sheet').hidden = true; $('sk-work').hidden = false; skPaint(); };
    $('sk-save').onclick = skSaveFile;
    let armed = 0;
    $('sk-new').onclick = () => { if (!armed) { armed = 1; $('sk-new').textContent = 'erase this sheet? tap again'; setTimeout(() => { armed = 0; $('sk-new').textContent = 'New sheet'; }, 2500); return; }
      armed = 0; $('sk-new').textContent = 'New sheet'; ctx.store.set(skKey(), {}); $('sk-back').click(); skShow(0); };
    document.querySelector('header .row').insertAdjacentHTML('beforeend', '<button id="sk-open" aria-label="Trace the sutra (shakyo)">写経 Trace</button>');
    $('sk-open').onclick = () => go('#shakyo.' + sutra.id);
  }
  // ─── END CHUNK: shakyo ──────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: sanskrit ────────────────────────────────────────────────────────────────────────────────────────────
  // Secondary layer: Sanskrit beside the passages that have a known source, and a calm reading practice for Devanagari (never in the meditate space).
  const SA = () => window.SutraSa;
  let saCur = -1, saTimer = 0, saEntry = null, saHover = {};
  const saState = () => { const v = ctx.store.get('sa', {}); return { ladder: [1, 2, 3].includes(v.ladder) ? v.ladder : 1, rev: v.rev && typeof v.rev === 'object' ? v.rev : {} }; };
  const saSave = (v) => ctx.store.set('sa', v);
  const saTexts = () => ctx.sa.texts || [];
  let saAllCache = null;
  const saVerseEntry = (t, v) => ({ id: `${t.id}.v${v.n}`, title: `${t.title.split('（')[0]} ${v.n === 'iti' ? 'colophon' : v.n}`, dev: v.dev, iast: v.iast, source: t.source,
    gloss: v.names ? `Names ${v.names[0][0]}–${v.names[v.names.length - 1][0]} of 1008.` : (t.id === 'adya' ? 'Ādyā Stotram, verse ' + v.n + '.' : ''), names: v.names ? v.names.map(([n, nm]) => [SA().toDev(nm), `${n}. ${nm}`]) : null, text: t.id });
  const saEntries = () => saAllCache || (saAllCache = ctx.sa.entries.concat(saTexts().flatMap((t) => t.verses.map((v) => saVerseEntry(t, v)))));
  const saSrc = (id) => ctx.sa.sources[id];
  const saCite = (id) => { const s = saSrc(id), what = s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.site)}「${esc(s.title)}」</a>` : `${esc(s.site)}「${esc(s.title)}」`;
    return `<cite>— ${what}、${esc(s.author)}${s.year ? '、' + esc(s.year) : ''}${lic(s)}、閲覧 ${esc(s.accessed)}</cite>${s.note ? `<p class="fine">${esc(s.note)}</p>` : ''}`; };
  const saQuote = (e) => `<blockquote lang="sa" class="saq">${esc(e.quote)}</blockquote><p class="sa-line"><span lang="sa" class="sa-dev">${esc(e.dev)}</span><br><i>${esc(e.iast)}</i></p><p>${esc(e.gloss)}</p>${saCite(e.source)}`;

  function saPassageBlock(sid, n) {
    const es = saEntries().filter((e) => e.where && e.where.sutra === sid && e.where.section === n);
    if (!es.length) return '';
    return `<details class="sch sa-ref" id="${esc(sid)}.s${n}-sa" data-s="${n}" data-school="sa"><summary>梵語 <span class="en-n">Sanskrit</span> <span class="tag">secondary</span></summary>` +
      es.map((e) => `<div class="saent"><h4>${esc(e.title)}</h4>${saQuote(e)}<p><a href="#sa.${esc(e.id)}" data-go="#sa.${esc(e.id)}">読み方を練習 · practise reading this</a></p></div>`).join('') + `</details>`;
  }

  function saBoard() {
    const e = saEntries().find((x) => x.id === saEntry) || saEntries()[0]; saEntry = e.id;
    const st = saState(), ak = SA().aksaras(e.dev);
    let n = 0;
    $('sa-board').className = 'sa-board l' + st.ladder;
    $('sa-board').innerHTML = SA().words(e.dev).map((w) => '<span class="sa-w">' + SA().wordAksaras(w).map((a) => {
      const i = n++, bd = SA().breakdown(a.dev), weak = (st.rev[a.dev] || 0) >= 2;
      return `<button class="sa-a${weak ? ' weak' : ''}" data-i="${i}" data-dev="${esc(a.dev)}" aria-label="${esc(a.dev)}"><span class="sa-d" lang="sa">${esc(a.dev)}</span><span class="sa-r">${SA().phonemes(a.dev).map((p, k) => `<span class="ph" data-k="${k}">${esc(p.iast)}</span>`).join('')}</span>${bd ? '<span class="sa-c" aria-hidden="true">+</span>' : ''}</button>`;
    }).join('') + '</span>').join(' ');
    $('sa-meta').innerHTML = `<p>${esc(e.gloss)}</p>` + (e.names ? `<ul class="sa-names">${e.names.map(([d, g]) => `<li><span lang="sa">${esc(d)}</span> ${esc(g)}</li>`).join('')}</ul>` : '') + saCite(e.source);
    $('sa-pick').value = e.id; saCur = -1; saPh = -1; $('sa-bd').textContent = '';
    document.querySelectorAll('#sa-ladder button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.l === st.ladder)));
    saWeak();
    return ak;
  }

  function saTap(btn) {
    const dev = btn.dataset.dev, st = saState(), bd = SA().breakdown(dev), iast = btn.querySelector('.sa-r').textContent;
    $('sa-bd').innerHTML = `<b lang="sa">${esc(dev)}</b> = ${esc(iast)}${bd ? ` <span class="sa-split">(${esc(bd.text)})</span>` : ''}`;
    btn.classList.add('peek'); setTimeout(() => btn.classList.remove('peek'), 2600);
    if (st.ladder > 1) { st.rev[dev] = (st.rev[dev] || 0) + 1; saSave(st); saWeak(); }
  }

  function saWeak() {
    const st = saState(), top = Object.entries(st.rev).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8);
    $('sa-weak').innerHTML = top.length ? '<b>まだ見ている音 · still revealing</b> ' + top.map(([d, c]) => `<span class="chip2" lang="sa">${esc(d)}<small>${c}</small></span>`).join('') : '<small>まだありません · none yet: tap an akṣara when the roman letters are hidden and it is remembered here.</small>';
    document.querySelectorAll('#sa-board .sa-a').forEach((b) => b.classList.toggle('weak', (st.rev[b.dataset.dev] || 0) >= 2));
  }

  let saPh = -1;                                                         // the phoneme inside the current akṣara
  function saStep() {
    const bs = [...document.querySelectorAll('#sa-board .sa-a')]; if (!bs.length) return false;
    const nOf = (b) => b.querySelectorAll('.ph').length || 1;
    if (saCur < 0 || saPh + 1 >= nOf(bs[saCur])) { saCur = (saCur + 1) % bs.length; saPh = 0; } else saPh++;
    bs.forEach((b) => b.classList.remove('cur')); document.querySelectorAll('#sa-board .ph.on').forEach((p) => p.classList.remove('on'));
    const b = bs[saCur], dev = b.dataset.dev, ph = SA().phonemes(dev), p = ph[saPh] || { iast: '', dev: '' };
    b.classList.add('cur'); const el = b.querySelector(`.ph[data-k="${saPh}"]`); if (el) el.classList.add('on');
    const seq = ph.map((q, k) => (k === saPh ? `<mark>${esc(q.iast)}</mark>` : esc(q.iast))).join(' · ');
    $('sa-bd').innerHTML = saState().ladder === 1 ? `<b lang="sa">${esc(dev)}</b> = ${seq} <span class="sa-split">— <span lang="sa">${esc(p.dev)}</span> ${esc(p.iast)}</span>`
      : `<b lang="sa">${esc(dev)}</b> <span class="sa-split">${ph.map((q, k) => (k === saPh ? '●' : '○')).join('')} <span lang="sa">${esc(p.dev)}</span></span>`;
    return saCur < bs.length - 1 || saPh + 1 < ph.length;
  }
  function saPlay() {
    if (saTimer) { clearInterval(saTimer); saTimer = 0; $('sa-play').textContent = '▶ 再生 play'; return; }
    $('sa-play').textContent = '❚❚ 止める pause';
    saTimer = setInterval(() => { if (!saStep()) { clearInterval(saTimer); saTimer = 0; $('sa-play').textContent = '▶ 再生 play'; } }, 420);
  }

  function saDrill() {
    const st = saState(), all = [...new Set(saEntries().flatMap((e) => SA().aksaras(e.dev).map((a) => a.dev)))];
    const w = all.map((d) => 1 + 3 * (st.rev[d] || 0)), tot = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot, k = 0; while (r > w[k] && k < all.length - 1) { r -= w[k]; k++; }
    const d = all[k], bd = SA().breakdown(d);
    $('sa-drill').innerHTML = `<div class="sa-big" lang="sa">${esc(d)}</div><p id="sa-ans" hidden><b>${esc(SA().toIast(d))}</b>${bd ? ` <span class="sa-split">(${esc(bd.text)})</span>` : ''}</p>` +
      `<button id="sa-show" data-d="${esc(d)}">見せる · show</button> <button id="sa-knew" data-d="${esc(d)}">わかった · I knew it</button> <button id="sa-next">次 · next</button>`;
  }

  function saTextsHtml() {
    const verse = (t, v) => `<div class="sa-v" id="sa.${esc(t.id)}.v${esc(v.n)}"><p class="sa-line"><span class="sa-n">${esc(v.n === 'iti' ? '—' : v.n)}</span> <span lang="sa" class="sa-dev">${esc(v.dev)}</span><br><i>${esc(v.iast)}</i></p>` +
      (v.names ? `<p class="sa-nl">${v.names.map(([n, nm]) => `<span><small>${n}</small> ${esc(nm)}</span>`).join(' ')}</p>` : '') +
      (v.agree && v.agree !== 'same' ? `<p class="fine sa-ws">${v.agree === 'pdf-only' ? 'Wikisource: この節なし · not in Wikisource' : `Wikisource ${esc(v.ws)} (${v.agree === 'variant' ? '表記の違い · spelling variant' : '異本 · another recension'}): <span lang="sa">${esc(v.wsDev)}</span>`}</p>` : '') +
      (v.note ? `<p class="fine">${esc(v.note)}</p>` : '') + `<p class="fine"><a href="#sa.${esc(t.id)}.v${esc(v.n)}" data-go="#sa.${esc(t.id)}.v${esc(v.n)}">読み方を練習 · practise this verse</a></p></div>`;
    return saTexts().map((t) => `<details class="sa-text" id="sa.${esc(t.id)}"><summary>全文 <span class="en-n">${esc(t.title)}</span></summary><p class="fine">${esc(t.note)}</p>${saCite(t.source)}${(t.cross || []).map(saCite).join('')}` +
      t.verses.map((v) => verse(t, v)).join('') +
      ((t.wsOnly || []).length ? `<h4>Wikisource のみの節 · verses only in Wikisource</h4>` + t.wsOnly.map((v) => `<p class="sa-line"><span class="sa-n">${esc(v.n)}</span> <span lang="sa" class="sa-dev">${esc(v.dev)}</span><br><i>${esc(v.iast)}</i></p>`).join('') + saCite('ws-kali') : '') + `</details>`).join('');
  }

  function saSection() {
    const e0 = saEntries()[0];
    return `<details id="sanskrit" class="sa"><summary>梵語 <span class="en-n">Sanskrit: reading practice</span> <span class="tag">secondary</span></summary><div class="sa-body">` +
      '<p class="fine">日本語が主です。ここは梵語の読み方の練習です。ローマ字を少しずつ隠して、デーヴァナーガリーだけで読めるようにします。</p>' +
      '<div id="sa-ladder" role="group" aria-label="Support ladder"><button data-l="1">1 ローマ字つき · full IAST</button><button data-l="2">2 触れると表示 · hover/tap</button><button data-l="3">3 文字だけ · Devanagari only</button></div>' +
      `<label>テキスト · text <select id="sa-pick" aria-label="Sanskrit text">${saEntries().filter((e) => !e.text).map((e) => `<option value="${esc(e.id)}">${esc(e.title)}${e.comparison ? ' (comparison)' : ''}</option>`).join('')}` +
      saTexts().map((t) => `<optgroup label="${esc(t.title)}">${saEntries().filter((e) => e.text === t.id).map((e) => `<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}</optgroup>`).join('') + `</select></label>` +
      '<div id="sa-board" class="sa-board" aria-label="Akṣaras"></div><p id="sa-bd" class="sa-bd" aria-live="polite"></p>' +
      '<div class="sa-ctl"><button id="sa-step">次の音へ · step ›</button><button id="sa-play">▶ 再生 play</button></div><p class="fine">一音ずつ進みます（子音・母音・ṃ/ḥ）。 · Steps one phoneme at a time: each consonant, the vowel, then ṃ or ḥ.</p><div id="sa-meta"></div>' +
      '<div id="sa-weak" class="sa-weak"></div><div class="sa-ctl"><button id="sa-drillbtn">苦手な音を練習 · practise weak akṣaras</button></div><div id="sa-drill" class="sa-drill"></div>' +
      saTextsHtml() + `<p class="fine">${ctx.sa.notFound.map(esc).join('<br>')}</p></div></details>`;
  }

  function saInit() {
    saEntry = saEntries()[0].id;
    document.addEventListener('click', (e) => {
      const L = e.target.closest('#sa-ladder button'); if (L) { const st = saState(); st.ladder = +L.dataset.l; saSave(st); saBoard(); return; }
      const A = e.target.closest('#sa-board .sa-a'); if (A) { saTap(A); return; }
      if (e.target.closest('#sa-step')) { saStep(); return; }
      if (e.target.closest('#sa-play')) { saPlay(); return; }
      if (e.target.closest('#sa-drillbtn') || e.target.closest('#sa-next')) { saDrill(); return; }
      const sh = e.target.closest('#sa-show'); if (sh) { $('sa-ans').hidden = false; const st = saState(); st.rev[sh.dataset.d] = (st.rev[sh.dataset.d] || 0) + 1; saSave(st); saWeak(); return; }
      const kn = e.target.closest('#sa-knew'); if (kn) { const st = saState(); st.rev[kn.dataset.d] = Math.max(0, (st.rev[kn.dataset.d] || 0) - 1); saSave(st); saWeak(); saDrill(); }
    });
    document.addEventListener('change', (e) => { if (e.target.id === 'sa-pick') { saEntry = e.target.value; saBoard(); history.pushState(null, '', '#sa.' + saEntry); ctx.store.set('pos', location.hash); } });
    document.addEventListener('mouseover', (e) => {                       // ladder 2: hovering shows the roman letters, and counts as a reveal (at most once a second per akṣara)
      const A = e.target.closest && e.target.closest('#sa-board.l2 .sa-a'); if (!A) return;
      const now = Date.now(); if (now - (saHover[A.dataset.dev] || 0) < 1000) return; saHover[A.dataset.dev] = now;
      const st = saState(); st.rev[A.dataset.dev] = (st.rev[A.dataset.dev] || 0) + 1; saSave(st); saWeak();
    });
  }
  function saOpen(id) {
    const d = $('sanskrit'); if (!d) return;
    quiet = true; d.open = true; quiet = false;
    if (id && saEntries().some((e) => e.id === id)) { saEntry = id; saBoard(); }
    const t = id && $('sa.' + id.split('.')[0]);
    if (t && t.classList.contains('sa-text') && saTexts().length) { quiet = true; t.open = true; quiet = false; }
    bring(id && id.includes('.v') ? $('sa-board') : t && !saEntries().some((e) => e.id === id) ? t : d, true);
  }
  // ─── END CHUNK: sanskrit ────────────────────────────────────────────────────────────────────────────────────────

  UI.decorate = function (s) {
    sutra = s; closePop();
    const sections = ctx.comm.sutras[s.id].sections;
    s.lines.forEach((_, i) => {
      const el = $('l' + i); if (!el) return;
      const a = document.createElement('span'); a.id = `${s.id}.p${i}`; a.className = 'anchor'; el.prepend(a);
      cells(i).forEach((c, k) => { c.id = `${s.id}.p${i}.c${k}`; c.tabIndex = 0; c.setAttribute('role', 'button'); c.dataset.p = i; c.dataset.c = k; c.setAttribute('aria-label', `${c.querySelector('.k').textContent} ${c.querySelector('rt').textContent}: readings`); });
    });
    sections.forEach((sec, n) => { const last = $('l' + sec.to); if (last) last.insertAdjacentHTML('afterend', commentaryHtml(sec, n)); });
    let b = $('bibliography'); if (b) b.remove(); b = $('sanskrit'); if (b) b.remove();
    $('lines').insertAdjacentHTML('afterend', saSection() + bibliography());
    saBoard();
    mark(Math.min(curP, s.lines.length - 1));
    if (first || after) { first = false; if (after) { history.replaceState(null, '', after); after = null; } route(); }
  };

  UI.init = function (c) {
    ctx = c;
    zenBuild(); skBuild(); saInit();
    document.body.insertAdjacentHTML('beforeend', '<div id="pop" role="dialog" aria-label="Character readings" hidden></div>' +
      '<nav id="pnav" aria-label="Passages"><button id="pn-prev" aria-label="Previous line">‹ 前 prev</button><span id="pn-at" aria-live="polite"></span><button id="pn-next" aria-label="Next line">次 next ›</button></nav>');
    $('pn-prev').onclick = () => step(-1); $('pn-next').onclick = () => step(1);
    const lines = $('lines');
    lines.addEventListener('click', (e) => { const c = e.target.closest('.c'); if (c) go(hashOf({ p: +c.dataset.p, c: +c.dataset.c }), 'quiet'), openPop(+c.dataset.p, +c.dataset.c), mark(+c.dataset.p), ctx.store.set('pos', location.hash); });
    lines.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('c')) { e.preventDefault(); e.target.click(); } });
    document.addEventListener('toggle', (e) => { const d = e.target; if (!quiet && d.matches && d.matches('details.sch') && d.open) go(`#${sutra.id}.s${d.dataset.s}-${d.dataset.school}`, 'quiet'); }, true);
    document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; } if (e.target.closest('.pclose')) { const p = $('pop'); closePop(); if (curP != null) go(hashOf({ p: curP }), 'quiet'); } });
    document.addEventListener('pointerdown', (e) => { if (!$('pop').hidden && !e.target.closest('#pop') && !e.target.closest('.c') && !e.target.closest('.zc')) { closePop(); go(hashOf({ p: curP }), 'quiet'); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (closePop()) go(hashOf({ p: curP }), 'quiet'); else if (zenOn) go(`#${sutra.id}.p${curP}`); else if (skOn) $('sk-exit').click(); } });
    window.addEventListener('popstate', route);
    if (!location.hash) { const last = ctx.store.get('pos', ''); if (HASH.test(last) || SA_HASH.test(last)) history.replaceState(null, '', last); }
  };
})();
