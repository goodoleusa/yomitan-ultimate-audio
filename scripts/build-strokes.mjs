// Extract the stroke paths of every kanji the chant texts use from KanjiVG into src/pages/strokes.json (for 写経 tracing).
// Run once per KanjiVG update: node scripts/build-strokes.mjs [dir-of-kanjivg-svgs]  (without a dir it fetches each file from the
// KanjiVG repository). KanjiVG is Ulrich Apel's, CC BY-SA 3.0; the credit travels in the output, the page makes no outside request.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { used } from './build-kanji.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SUTRAS = `${ROOT}/src/pages/sutras.json`;
export const OUT = `${ROOT}/src/pages/strokes.json`;
const RAW = 'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/';
const CREDIT = {
  name: 'KanjiVG', holder: 'Ulrich Apel and contributors', license: 'CC BY-SA 3.0',
  url: 'https://kanjivg.tagaini.net/', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  note: 'Stroke paths and their order are from KanjiVG, bundled here; the page makes no outside request for them. Grid 109 x 109.',
};

const file = (ch) => ch.codePointAt(0).toString(16).padStart(5, '0') + '.svg';

/** One KanjiVG file to its strokes in order: the path data of each <path id="kvg:XXXXX-sN">, sorted by N. */
export function strokesOf(svg) {
  const out = [];
  for (const m of svg.matchAll(/<path\b[^>]*\bid="kvg:[0-9a-f]+(?:-[A-Za-z0-9]+)*-s(\d+)"[^>]*\bd="([^"]+)"/g)) out.push([+m[1], m[2].trim()]);
  return out.sort((a, b) => a[0] - b[0]).map(([, d]) => d);
}

async function load(ch, dir) {
  if (dir) { const p = `${dir}/${file(ch)}`; return existsSync(p) ? readFileSync(p, 'utf8') : null; }
  const r = await fetch(RAW + file(ch));
  return r.ok ? r.text() : null;
}

export async function build(dir) {
  const chars = used(JSON.parse(readFileSync(SUTRAS, 'utf8'))), out = {}, missing = [];
  for (let i = 0; i < chars.length; i += 16) {
    const got = await Promise.all(chars.slice(i, i + 16).map((ch) => load(ch, dir)));
    got.forEach((svg, k) => { const ch = chars[i + k], s = svg && strokesOf(svg); if (s && s.length) out[ch] = s; else missing.push(ch); });
  }
  return { credit: CREDIT, missing, chars: out };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = await build(process.argv[2]);
  writeFileSync(OUT, JSON.stringify(data) + '\n');
  console.log(`wrote ${OUT}: ${Object.keys(data.chars).length} characters, missing ${data.missing.join('') || 'none'}`);
}
