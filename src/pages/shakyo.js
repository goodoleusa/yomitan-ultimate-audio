/* shakyo.js: 写経, tracing a sutra one character at a time. A classic script (window.SutraShakyo) that Node can also require.
   Pure functions over plain data: KanjiVG stroke paths (109 x 109 grid) in, a judgement, packed ink, progress and a finished sheet out.
   The page (sutra.ui.js, chunk shakyo) owns the pointer, the DOM and localStorage; the tests drive these functions directly. */
(function (root) {
  // ─── CHUNK: constants ─────────────────────────────────────────────────────────────────────────────────────────────
  const GRID = 109;                 // KanjiVG's box
  const N = 24;                     // points a stroke is resampled to before two strokes are compared
  const PER_COL = 17;               // a shakyo sheet: seventeen characters to a column, the traditional count
  const TOL = 12, TOL_PER_LEN = 0.08;   // a stroke passes when its mean distance to the model is under TOL + TOL_PER_LEN * model length
  // ─── END CHUNK: constants ─────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: geometry ──────────────────────────────────────────────────────────────────────────────────────────────
  /** SVG path data (M m L l C c S s Z, as KanjiVG writes it) to a polyline of [x, y] points, each cubic flattened to 8 segments. */
  function parse(d) {
    const out = [], nums = (s) => (s.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || []).map(Number);
    let x = 0, y = 0, sx = 0, sy = 0, cx = null, cy = null;
    const cubic = (x1, y1, x2, y2, x3, y3) => {
      for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t;
        out.push([u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]); }
      cx = x2; cy = y2; x = x3; y = y3;
    };
    for (const [, cmd, args] of String(d).matchAll(/([MmLlCcSsZz])([^MmLlCcSsZz]*)/g)) {
      const a = nums(args), rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'Z') { x = sx; y = sy; out.push([x, y]); cx = null; continue; }
      if (C === 'M') { x = ox + a[0]; y = oy + a[1]; sx = x; sy = y; out.push([x, y]); for (let i = 2; i + 1 < a.length; i += 2) { const bx = rel ? x : 0, by = rel ? y : 0; x = bx + a[i]; y = by + a[i + 1]; out.push([x, y]); } cx = null; continue; }
      const step = C === 'L' ? 2 : C === 'S' ? 4 : 6;
      for (let i = 0; i + step <= a.length; i += step) {
        const bx = rel ? x : 0, by = rel ? y : 0, v = a.slice(i, i + step).map((n, k) => n + (k % 2 ? by : bx));
        if (C === 'L') { x = v[0]; y = v[1]; out.push([x, y]); cx = null; }
        else if (C === 'C') cubic(v[0], v[1], v[2], v[3], v[4], v[5]);
        else cubic(cx == null ? x : 2 * x - cx, cy == null ? y : 2 * y - cy, v[0], v[1], v[2], v[3]);
      }
    }
    return out;
  }

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function length(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }
  const diag = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };

  /** n points evenly spaced along the polyline (a single point, or none, repeats). */
  function resample(pts, n = N) {
    if (!pts.length) return [];
    const L = length(pts);
    if (L === 0 || pts.length === 1) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
    const out = [[pts[0][0], pts[0][1]]], step = L / (n - 1);
    let acc = 0, i = 1, prev = pts[0];
    while (out.length < n - 1 && i < pts.length) {
      const seg = dist(prev, pts[i]);
      if (acc + seg >= step && seg > 0) { const t = (step - acc) / seg; prev = [prev[0] + t * (pts[i][0] - prev[0]), prev[1] + t * (pts[i][1] - prev[1])]; out.push(prev); acc = 0; }
      else { acc += seg; prev = pts[i]; i++; }
    }
    while (out.length < n) out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
    return out;
  }
  // ─── END CHUNK: geometry ──────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: judge ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** Compare a traced stroke with a model stroke. Direction is learnt from the hint, so a reversed stroke passes but says rev. */
  function match(user, model) {
    const u = resample(user), m = resample(model), ml = length(m), ud = diag(u), md = diag(m);   // size by extent: a finger's wobble does not count
    if (!u.length || !m.length) return { ok: false, err: Infinity, rev: false };
    let f = 0, r = 0;
    for (let i = 0; i < N; i++) { f += dist(u[i], m[i]); r += dist(u[N - 1 - i], m[i]); }
    f /= N; r /= N;
    const rev = r < f, err = Math.min(f, r), tol = TOL + TOL_PER_LEN * ml;
    const sized = ud >= 0.35 * md - 6 && ud <= 2 * md + 15;
    return { ok: err <= tol && sized, err: Math.round(err * 10) / 10, rev };
  }

  /** One traced stroke against a character's strokes, in order. state = { n: strokes accepted }.
      Returns the next state and a verdict: ok (stroke n accepted), order (it matches a later stroke k instead), miss, or free
      (no stroke data for this character: every stroke is kept and the hand says when it is done). */
  function trace(state, user, strokes) {
    const n = state && state.n || 0;
    if (!strokes || !strokes.length) return { state: { n: n + 1 }, verdict: { kind: 'free', stroke: n, done: false } };
    if (n >= strokes.length) return { state: { n }, verdict: { kind: 'miss', stroke: n, done: true } };
    const pts = (s) => parse(s), here = match(user, pts(strokes[n]));
    if (here.ok) return { state: { n: n + 1 }, verdict: { kind: 'ok', stroke: n, rev: here.rev, err: here.err, done: n + 1 === strokes.length } };
    for (let k = n + 1; k < strokes.length; k++) if (match(user, pts(strokes[k])).ok) return { state: { n }, verdict: { kind: 'order', stroke: n, other: k, done: false } };
    return { state: { n }, verdict: { kind: 'miss', stroke: n, err: here.err, done: false } };
  }
  // ─── END CHUNK: judge ─────────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: ink ───────────────────────────────────────────────────────────────────────────────────────────────────
  /** A traced stroke to a short string for localStorage: points about 3 units apart (at most 32), whole grid units. */
  function pack(pts) {
    const n = Math.max(2, Math.min(32, Math.round(length(pts) / 3) + 2));
    const clamp = (v) => Math.max(0, Math.min(GRID, Math.round(v)));
    return resample(pts, n).map(([x, y]) => clamp(x) + ',' + clamp(y)).join(' ');
  }
  const unpack = (s) => String(s).trim().split(/\s+/).filter(Boolean).map((p) => p.split(',').map(Number));
  // ─── END CHUNK: ink ───────────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: progress ──────────────────────────────────────────────────────────────────────────────────────────────
  /** Every character of a sutra in reading order, with the line (p) and cell (c) the reader page gives it. */
  function charsOf(sutra) {
    const out = [];
    sutra.lines.forEach((line, p) => { let c = 0; for (const ph of line.chars.split('/')) for (const ch of ph.split('|')) out.push({ ch, p, c: c++ }); });
    return out;
  }

  /** A sheet's progress as stored: { at, ink: { i: [packed] }, done: { i: 1 }, finished }. Anything else becomes a fresh sheet. */
  function clean(v, total) {
    const ok = v && typeof v === 'object', ink = ok && v.ink && typeof v.ink === 'object' ? v.ink : {}, done = ok && v.done && typeof v.done === 'object' ? v.done : {};
    const at = ok && Number.isInteger(v.at) && v.at >= 0 && v.at < total ? v.at : 0;
    return { at, ink, done, finished: ok && typeof v.finished === 'string' ? v.finished : null };
  }

  function summary(chars, prog) {
    const done = chars.reduce((s, _, i) => s + (prog.done[i] ? 1 : 0), 0);
    let next = chars.findIndex((_, i) => !prog.done[i]);
    return { done, total: chars.length, next, complete: done === chars.length };
  }

  /** The column (of PER_COL) holding character i, as indexes: the strip of per-character progress the page shows. */
  function column(i, total) { const s = Math.floor(i / PER_COL) * PER_COL; return Array.from({ length: Math.min(PER_COL, total - s) }, (_, k) => s + k); }
  // ─── END CHUNK: progress ──────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: sheet ─────────────────────────────────────────────────────────────────────────────────────────────────
  const escX = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** The finished sheet as a standalone SVG: the title column on the right, the traced ink in columns of seventeen read top to bottom,
      right to left, the date at the end. Untraced cells stay blank paper. Same input, same bytes. */
  function sheetSvg(sutra, chars, prog, date) {
    const cell = GRID, cols = Math.ceil(chars.length / PER_COL), W = (cols + 2) * cell + 2 * cell, H = (PER_COL + 2) * cell;
    const colX = (k) => W - cell - (k + 2) * cell;   // column 0 sits left of the title column
    const strokes = chars.map((_, i) => {
      const ink = prog.ink[i]; if (!ink || !ink.length) return '';
      const x = colX(Math.floor(i / PER_COL)), y = cell + (i % PER_COL) * cell, s = 0.86, o = cell * (1 - s) / 2;
      return `<g transform="translate(${x + o} ${y + o}) scale(${s})">` + ink.map((p) => `<polyline points="${escX(p)}"/>`).join('') + '</g>';
    }).join('');
    const tch = [...sutra.title], step = Math.min(cell * 0.9, (H - cell * 2.4) / tch.length), fs = Math.round(Math.min(cell * 0.8, step * 0.92));
    const title = tch.map((ch, i) => `<text x="${W - 1.5 * cell}" y="${Math.round(cell * 1.2 + fs * 0.85 + i * step)}" font-size="${fs}">${escX(ch)}</text>`).join('');
    const tail = date ? [...date].map((ch, i) => `<text class="d" x="${colX(cols) + cell / 2}" y="${cell * 1.6 + i * cell * 0.45}">${escX(ch)}</text>`).join('') : '';
    const rules = Array.from({ length: cols + 3 }, (_, k) => `<line x1="${colX(k - 2)}" y1="${cell * 0.6}" x2="${colX(k - 2)}" y2="${H - cell * 0.6}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      `<rect width="${W}" height="${H}" fill="#f6f1e4"/><g stroke="#d9cfb8" stroke-width="1.2">${rules}</g>` +
      `<g fill="#1d1a16" font-family="serif" text-anchor="middle">${title}</g>` +
      `<g fill="none" stroke="#1d1a16" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${strokes}</g>` +
      `<g fill="#5a5245" font-family="serif" font-size="${cell * 0.4}" text-anchor="middle">${tail}</g></svg>`;
  }
  // ─── END CHUNK: sheet ─────────────────────────────────────────────────────────────────────────────────────────────

  const api = { GRID, PER_COL, parse, length, resample, match, trace, pack, unpack, charsOf, clean, summary, column, sheetSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SutraShakyo = api;
})(typeof window !== 'undefined' ? window : globalThis);
