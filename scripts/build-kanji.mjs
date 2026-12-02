// Extract the kanji the chant texts use from KANJIDIC2 into src/pages/kanji.json (on, kun, English meanings).
// Run once per dictionary update: node scripts/build-kanji.mjs path/to/kanjidic2.xml.gz
// KANJIDIC2 is the Electronic Dictionary Research and Development Group's file, CC BY-SA 4.0 (credit travels in the output).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SUTRAS = `${ROOT}/src/pages/sutras.json`;
export const OUT = `${ROOT}/src/pages/kanji.json`;
const CREDIT = {
  name: 'KANJIDIC2', holder: 'Electronic Dictionary Research and Development Group', license: 'CC BY-SA 4.0',
  url: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  note: 'Readings and meanings are from KANJIDIC2, bundled here; the page makes no outside request for them.',
};
// KANJIDIC2 gives no English meaning for a few rare characters the sutras use only inside a transliteration or a compound.
// Their meaning here is written for this page (the sense in the sutra), marked mSrc: 'page' so the popup can say so.
export const PAGE_MEANINGS = {
  '磲': ['giant clam (in 硨磲, one of the seven treasures)'],
  '睺': ['used for its sound in 摩睺羅伽 (mahoraga, the great serpent beings)'],
  '蚖': ['a venomous snake or lizard (in 蚖蛇)'],
};
const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function used(sutras) {
  const set = new Set();
  for (const s of sutras.sutras) for (const l of s.lines) for (const c of l.chars.replace(/[|/]/g, '')) if (/\p{Script=Han}/u.test(c)) set.add(c);
  return [...set].sort();
}

export function extract(xml, wanted) {
  const want = new Set(wanted), chars = {};
  for (const m of xml.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
    const lit = m[1].match(/<literal>(.*?)<\/literal>/)?.[1];
    if (!want.has(lit)) continue;
    const pick = (re) => [...m[1].matchAll(re)].map((x) => dec(x[1]));
    const meaning = [...m[1].matchAll(/<meaning>([^<]*)<\/meaning>/g)].map((x) => dec(x[1]));   // no m_lang attribute = English
    chars[lit] = { on: pick(/<reading r_type="ja_on">([^<]*)<\/reading>/g), kun: pick(/<reading r_type="ja_kun">([^<]*)<\/reading>/g), m: meaning.slice(0, 6) };
    if (!chars[lit].m.length && PAGE_MEANINGS[lit]) { chars[lit].m = PAGE_MEANINGS[lit]; chars[lit].mSrc = 'page'; }
  }
  return { credit: CREDIT, chars };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = process.argv[2];
  if (!src) { console.error('usage: node scripts/build-kanji.mjs kanjidic2.xml.gz'); process.exit(2); }
  const xml = gunzipSync(readFileSync(src)).toString('utf8');
  const out = extract(xml, used(JSON.parse(readFileSync(SUTRAS, 'utf8'))));
  writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log(`wrote ${OUT}: ${Object.keys(out.chars).length} kanji`);
}
