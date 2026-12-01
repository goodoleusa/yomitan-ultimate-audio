/* sa.js: Devanagari <-> IAST, akṣara segmentation and conjunct breakdown. A classic script (window.SutraSa) that Node can also require.
   Pure functions over strings; the page's Sanskrit reading practice and the tests share it. */
(function (root) {
  // ─── CHUNK: tables ────────────────────────────────────────────────────────────────────────────────────────────────
  const CONS = { k: 'क', kh: 'ख', g: 'ग', gh: 'घ', 'ṅ': 'ङ', c: 'च', ch: 'छ', j: 'ज', jh: 'झ', 'ñ': 'ञ', 'ṭ': 'ट', 'ṭh': 'ठ', 'ḍ': 'ड', 'ḍh': 'ढ', 'ṇ': 'ण',
    t: 'त', th: 'थ', d: 'द', dh: 'ध', n: 'न', p: 'प', ph: 'फ', b: 'ब', bh: 'भ', m: 'म', y: 'य', r: 'र', l: 'ल', v: 'व', 'ś': 'श', 'ṣ': 'ष', s: 'स', h: 'ह' };
  const VOW = { a: ['अ', ''], 'ā': ['आ', 'ा'], i: ['इ', 'ि'], 'ī': ['ई', 'ी'], u: ['उ', 'ु'], 'ū': ['ऊ', 'ू'], 'ṛ': ['ऋ', 'ृ'], 'ṝ': ['ॠ', 'ॄ'], e: ['ए', 'े'], ai: ['ऐ', 'ै'], o: ['ओ', 'ो'], au: ['औ', 'ौ'] };
  const VIRAMA = '्', ANUSVARA = 'ं', VISARGA = 'ः', AVAGRAHA = 'ऽ', OM = 'ॐ';
  const D2I_C = Object.fromEntries(Object.entries(CONS).map(([i, d]) => [d, i]));
  const D2I_V = Object.fromEntries(Object.entries(VOW).map(([i, [ind]]) => [ind, i]));
  const D2I_M = Object.fromEntries(Object.entries(VOW).filter(([, [, m]]) => m).map(([i, [, m]]) => [m, i]));
  const isCons = (c) => c in D2I_C, isMatra = (c) => c in D2I_M;
  const norm = (s) => String(s).normalize('NFC').toLowerCase().replace(/‍|‌/g, '').replace(/ṁ/g, 'ṃ').replace(/m̐/g, 'ṃ');
  // ─── END CHUNK: tables ────────────────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: iast-to-devanagari ────────────────────────────────────────────────────────────────────────────────────
  function tok(s, i) {                      // the longest IAST letter at i: [letter, kind]
    for (const n of [3, 2, 1]) {
      const t = s.slice(i, i + n);
      if (n === 2 && (t === 'ai' || t === 'au')) return [t, 'V'];
      if (t in CONS && t.length === n && !(n === 1 && false)) return [t, 'C'];
      if (n === 1 && t in VOW) return [t, 'V'];
    }
    return [s[i], 'X'];
  }

  /** IAST text to Devanagari. Words only: punctuation and hyphens are dropped, ṁ is ṃ, an apostrophe is the avagraha. */
  function toDev(iast) {
    const s = norm(iast).replace(/[-,;.!?:()"“”]/g, ' ').replace(/’|'/g, "'");
    let out = '', i = 0, pendingCons = false;
    const closeCons = () => { if (pendingCons) { out += VIRAMA; pendingCons = false; } };
    while (i < s.length) {
      if (s.startsWith('oṃ', i) && (i + 2 >= s.length || s[i + 2] === ' ')) { closeCons(); out += OM; i += 2; continue; }
      const [t, k] = tok(s, i);
      if (k === 'C') {
        if (pendingCons) out += VIRAMA;
        out += CONS[t]; pendingCons = true; i += t.length; continue;
      }
      if (k === 'V') {
        if (pendingCons) { out += VOW[t][1]; pendingCons = false; } else out += VOW[t][0];
        i += t.length; continue;
      }
      closeCons();
      if (t === 'ṃ') out += ANUSVARA; else if (t === 'ḥ') out += VISARGA; else if (t === "'") out += AVAGRAHA; else if (t === ' ') out += ' ';
      i += 1;
    }
    closeCons();
    return out.replace(/ +/g, ' ').trim();
  }
  // ─── END CHUNK: iast-to-devanagari ────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: devanagari-to-iast ────────────────────────────────────────────────────────────────────────────────────
  /** Akṣaras of one Devanagari word: each {dev, iast}. A conjunct stays whole (क्ष्या); a final dead consonant (द्) is its own akṣara. */
  function wordAksaras(w) {
    const cs = [...w.replace(/‍|‌/g, '')], out = [];
    let i = 0;
    while (i < cs.length) {
      const c = cs[i];
      if (c === OM) { out.push({ dev: OM, iast: 'oṃ' }); i++; continue; }
      if (c === AVAGRAHA) { out.push({ dev: c, iast: "'" }); i++; continue; }
      if (c in D2I_V) {
        let dev = c, iast = D2I_V[c]; i++;
        while (cs[i] === ANUSVARA || cs[i] === VISARGA) { dev += cs[i]; iast += cs[i] === ANUSVARA ? 'ṃ' : 'ḥ'; i++; }
        out.push({ dev, iast }); continue;
      }
      if (isCons(c)) {
        let dev = c, parts = [D2I_C[c]]; i++;
        let vowel = 'a', closed = false;
        for (;;) {
          if (cs[i] === VIRAMA) {
            dev += VIRAMA; i++;
            if (i < cs.length && isCons(cs[i])) { dev += cs[i]; parts.push(D2I_C[cs[i]]); i++; continue; }
            closed = true; vowel = ''; break;
          }
          if (isMatra(cs[i])) { dev += cs[i]; vowel = D2I_M[cs[i]]; i++; }
          break;
        }
        let tail = '';
        while (cs[i] === ANUSVARA || cs[i] === VISARGA) { dev += cs[i]; tail += cs[i] === ANUSVARA ? 'ṃ' : 'ḥ'; i++; }
        out.push({ dev, iast: parts.join('') + vowel + tail, conj: parts.length > 1 || closed ? { parts, vowel, closed } : null });
        continue;
      }
      i++;                                       // a mark we do not read (danda, digit, stray sign)
    }
    return out;
  }

  const WORD_SPLIT = /[\s।॥|,;.!?()"“”-]+/;
  const words = (dev) => String(dev).split(WORD_SPLIT).filter(Boolean);
  const aksaras = (dev) => words(dev).flatMap((w) => wordAksaras(w));
  const toIast = (dev) => words(dev).map((w) => wordAksaras(w).map((a) => a.iast).join('')).join(' ');

  /** "क्ष = k + ṣa" for a conjunct akṣara; null for a simple one. */
  function breakdown(dev) {
    const a = wordAksaras(dev)[0];
    if (!a || !a.conj || a.conj.parts.length < 2) return null;
    const { parts, vowel } = a.conj, last = parts.length - 1;
    const bits = parts.map((p, i) => (i === last ? p + vowel : p));
    return { dev: a.dev, parts: bits, text: `${a.dev} = ${bits.join(' + ')}` };
  }
  // ─── END CHUNK: devanagari-to-iast ────────────────────────────────────────────────────────────────────────────────

  // ─── CHUNK: phonemes ──────────────────────────────────────────────────────────────────────────────────────────────
  /** The phonemes of one akṣara, in order, each {iast, dev}: a consonant as its dead form (क्), the vowel as its own letter (आ),
      then ṃ (ं) or ḥ (ः). क्ष्या → k ṣ y ā; दुः → d u ḥ; ॐ → o ṃ. The reading practice steps through these, one sound at a time. */
  function phonemes(dev) {
    const a = wordAksaras(dev)[0];
    if (!a) return [];
    if (a.dev === OM) return [{ iast: 'o', dev: 'ओ' }, { iast: 'ṃ', dev: ANUSVARA }];
    if (a.dev === AVAGRAHA) return [{ iast: "'", dev: AVAGRAHA }];
    const out = [], tailOf = (s) => [...s].filter((c) => c === ANUSVARA || c === VISARGA).map((c) => ({ iast: c === ANUSVARA ? 'ṃ' : 'ḥ', dev: c }));
    const first = [...a.dev][0];
    if (first in D2I_V) return [{ iast: D2I_V[first], dev: first }, ...tailOf(a.dev)];
    const parts = a.conj ? a.conj.parts : [D2I_C[first]];
    const vowel = a.conj ? a.conj.vowel : a.iast.replace(/[ṃḥ]+$/, '').slice(parts[0].length);
    for (const p of parts) out.push({ iast: p, dev: CONS[p] + VIRAMA });
    if (vowel) out.push({ iast: vowel, dev: VOW[vowel][0] });
    return out.concat(tailOf(a.dev));
  }
  // ─── END CHUNK: phonemes ──────────────────────────────────────────────────────────────────────────────────────────

  const api = { toDev, toIast, aksaras, wordAksaras, words, breakdown, phonemes, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SutraSa = api;
})(typeof window !== 'undefined' ? window : globalThis);
