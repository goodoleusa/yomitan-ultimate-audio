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
      `<dl><dt>この経での読み · chanted</dt><dd><b>${esc(on)}</b></dd>${e ? row('音読み · on', e.on) + row('訓読み · kun', e.kun) + row('意味 · meaning', e.m) : '<dt>読み</dt><dd>辞書にありません</dd>'}</dl>` +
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
  const cite = (src) => { const s = ctx.comm.sources[src]; return `<cite>— <a href="${esc(s.url)}" rel="noopener">${esc(s.site)}「${esc(s.title)}」</a>、${esc(s.author)}${s.year ? '、' + esc(s.year) : ''}、閲覧 ${esc(s.accessed)}</cite>`; };
  const quote = (q) => `<blockquote lang="ja">「${esc(q.text)}」</blockquote>${cite(q.source)}${q.note ? `<p class="fine">${esc(q.note)}</p>` : ''}`;

  function schoolBlock(sid, n, sch, sec, spec) {
    const quotes = (sec.q && sec.q[sch.id]) || [], ptr = (ctx.comm.pointers[sid] || {})[sch.id];
    const body = quotes.length ? quotes.map(quote).join('') + '<p class="fine">現代のページからの短い引用です。全文はリンク先をご覧ください。</p>'
      : `<p class="missing">${esc(ctx.comm.missing)}</p>`;
    const tag = quotes.length ? '引用あり' : '未収録';
    return `<details class="sch${quotes.length ? ' has' : ''}" id="${esc(sid)}.s${n}-${sch.id}" data-s="${n}" data-school="${sch.id}"><summary>${esc(sch.ja)} <span class="en-n">${esc(sch.en)}</span> <span class="tag">${tag}</span></summary>${body}${ptr ? `<p class="fine">${esc(ptr)}</p>` : ''}</details>`;
  }

  function commentaryHtml(sec, n) {
    const sid = sutra.id, refs = (sec.refs || []).length ? `<details class="sch has" id="${esc(sid)}.s${n}-ref" data-s="${n}" data-school="ref"><summary>関連資料 <span class="en-n">Related reading</span> <span class="tag">引用あり</span></summary>${sec.refs.map(quote).join('')}</details>` : '';
    return `<section class="comm" id="${esc(sid)}.s${n}" aria-label="Commentaries: ${esc(sec.title)}"><h3>${esc(sec.title)} <small>解説 · commentaries by school</small></h3>` +
      ctx.comm.schools.map((s) => schoolBlock(sid, n, s, sec)).join('') + refs + `</section>`;
  }

  function bibliography() {
    const c = ctx.comm, by = {};
    const add = (k, o) => (by[k] = by[k] || []).push(o);
    for (const [id, s] of Object.entries(c.sources)) add(s.school, { ...s, id });
    for (const f of c.further) add(f.school, f);
    const name = (k) => (k === 'ref' ? '関連資料 · Related reading' : c.schools.find((s) => s.id === k).ja + ' ' + c.schools.find((s) => s.id === k).en);
    const order = [...c.schools.map((s) => s.id), 'ref'].filter((k) => by[k]);
    const item = (s) => `<li>${esc(s.author)}「${esc(s.title)}」${esc(s.site)}${s.year ? '、' + esc(s.year) : ''}${s.url ? `。<a href="${esc(s.url)}" rel="noopener">${esc(s.url)}</a>（閲覧 ${esc(s.accessed)}）` : '。'}${s.note ? ` <small>${esc(s.note)}</small>` : ''}</li>`;
    const k = ctx.kanji.credit;
    return `<section id="bibliography" class="biblio"><h2>出典・参考文献 <small>Sources</small></h2>` + order.map((key) => `<h3>${esc(name(key))}</h3><ul>${by[key].map(item).join('')}</ul>`).join('') +
      `<h3>辞書 · Dictionary</h3><ul><li><a href="${esc(k.url)}" rel="noopener">${esc(k.name)}</a>, ${esc(k.holder)}, <a href="${esc(k.licenseUrl)}" rel="noopener">${esc(k.license)}</a>。${esc(k.note)}</li></ul>` +
      `<h3>経文 · Sutra texts</h3><ul><li>経文と訓読は数百年前の公有の文献です。英訳は本ページのために書き下ろしたものです。</li></ul></section>`;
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
    $('zen-text').innerHTML = `<div class="zchant" lang="ja">${chant}</div><p class="zkun" lang="ja">${esc(line.kun)}</p><p class="zen-en" lang="en">${esc(line.en || '')}</p>`;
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
    if (n > 1) while (p === lastBell) p = Math.floor(Math.random() * n);   // never the same passage twice running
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
      '<div id="zen-text" class="ztext" aria-live="polite"></div><p id="zen-at" class="zat"></p>' +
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

  UI.decorate = function (s) {
    sutra = s; closePop();
    const sections = ctx.comm.sutras[s.id].sections;
    s.lines.forEach((_, i) => {
      const el = $('l' + i); if (!el) return;
      const a = document.createElement('span'); a.id = `${s.id}.p${i}`; a.className = 'anchor'; el.prepend(a);
      cells(i).forEach((c, k) => { c.id = `${s.id}.p${i}.c${k}`; c.tabIndex = 0; c.setAttribute('role', 'button'); c.dataset.p = i; c.dataset.c = k; c.setAttribute('aria-label', `${c.querySelector('.k').textContent} ${c.querySelector('rt').textContent}: readings`); });
    });
    sections.forEach((sec, n) => { const last = $('l' + sec.to); if (last) last.insertAdjacentHTML('afterend', commentaryHtml(sec, n)); });
    let b = $('bibliography'); if (b) b.remove();
    $('lines').insertAdjacentHTML('afterend', bibliography());
    mark(Math.min(curP, s.lines.length - 1));
    if (first || after) { first = false; if (after) { history.replaceState(null, '', after); after = null; } route(); }
  };

  UI.init = function (c) {
    ctx = c;
    zenBuild();
    document.body.insertAdjacentHTML('beforeend', '<div id="pop" role="dialog" aria-label="Character readings" hidden></div>' +
      '<nav id="pnav" aria-label="Passages"><button id="pn-prev" aria-label="Previous line">‹ 前 prev</button><span id="pn-at" aria-live="polite"></span><button id="pn-next" aria-label="Next line">次 next ›</button></nav>');
    $('pn-prev').onclick = () => step(-1); $('pn-next').onclick = () => step(1);
    const lines = $('lines');
    lines.addEventListener('click', (e) => { const c = e.target.closest('.c'); if (c) go(hashOf({ p: +c.dataset.p, c: +c.dataset.c }), 'quiet'), openPop(+c.dataset.p, +c.dataset.c), mark(+c.dataset.p), ctx.store.set('pos', location.hash); });
    lines.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('c')) { e.preventDefault(); e.target.click(); } });
    document.addEventListener('toggle', (e) => { const d = e.target; if (!quiet && d.matches && d.matches('details.sch') && d.open) go(`#${sutra.id}.s${d.dataset.s}-${d.dataset.school}`, 'quiet'); }, true);
    document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; } if (e.target.closest('.pclose')) { const p = $('pop'); closePop(); if (curP != null) go(hashOf({ p: curP }), 'quiet'); } });
    document.addEventListener('pointerdown', (e) => { if (!$('pop').hidden && !e.target.closest('#pop') && !e.target.closest('.c') && !e.target.closest('.zc')) { closePop(); go(hashOf({ p: curP }), 'quiet'); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (closePop()) go(hashOf({ p: curP }), 'quiet'); else if (zenOn) go(`#${sutra.id}.p${curP}`); } });
    window.addEventListener('popstate', route);
    if (!location.hash) { const last = ctx.store.get('pos', ''); if (HASH.test(last)) history.replaceState(null, '', last); }
  };
})();
