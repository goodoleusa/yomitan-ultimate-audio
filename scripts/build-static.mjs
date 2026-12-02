// Build the static sutra page: site/sutra/index.html from the worker's own page.
// One source: src/pages/sutra.html (markup + styles), src/pages/sutras.json (the data),
// src/pages/sutra.static.js (the device-voice player that replaces the VOICEVOX one).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const PAGES = `${ROOT}/src/pages`;
export const OUT = `${ROOT}/site/sutra/index.html`;

export function buildStatic() {
  const html = readFileSync(`${PAGES}/sutra.html`, 'utf8');
  const data = JSON.stringify(JSON.parse(readFileSync(`${PAGES}/sutras.json`, 'utf8'))).replace(/</g, '\\u003c');
  const player = readFileSync(`${PAGES}/sutra.static.js`, 'utf8');
  const ui = readFileSync(`${PAGES}/sutra.ui.js`, 'utf8');
  const json = (name) => JSON.stringify(JSON.parse(readFileSync(`${PAGES}/${name}.json`, 'utf8'))).replace(/</g, '\\u003c');
  const UI_TAG = '<script src="/sutra/ui.js"></script>';
  if (!html.includes(UI_TAG)) throw new Error('sutra.html lost its ui.js tag');
  const SA_TAG = '<script src="/sutra/sa.js"></script>';
  if (!html.includes(SA_TAG)) throw new Error('sutra.html lost its sa.js tag');
  const SK_TAG = '<script src="/sutra/shakyo.js"></script>';
  if (!html.includes(SK_TAG)) throw new Error('sutra.html lost its shakyo.js tag');
  const page = html.replace(SA_TAG, `<script>\n${readFileSync(`${PAGES}/sa.js`, 'utf8')}</script>`).replace(SK_TAG, () => `<script>\n${readFileSync(`${PAGES}/shakyo.js`, 'utf8')}</script>`).replace(UI_TAG, `<script>\n${ui}</script>`);
  const i = page.lastIndexOf('<script>');
  const j = page.lastIndexOf('</script>');
  if (i < 0 || j < i) throw new Error('sutra.html has no player script to replace');
  const zen = JSON.parse(readFileSync(`${PAGES}/zen.json`, 'utf8'));
  for (const i of zen.images) i.src = `data:image/webp;base64,${readFileSync(`${PAGES}/zen/${i.file}`).toString('base64')}`;
  const zenTag = JSON.stringify(zen).replace(/</g, '\\u003c');
  const tags = `<script type="application/json" id="sutras">${data}</script>\n<script type="application/json" id="kanji">${json('kanji')}</script>\n<script type="application/json" id="commentary">${json('commentary')}</script>\n<script type="application/json" id="zenjson">${zenTag}</script>\n<script type="application/json" id="sajson">${json('sanskrit')}</script>\n<script type="application/json" id="strokes">${json('strokes')}</script>`;
  return page.slice(0, i) + `${tags}\n<script>\n${player}</script>` + page.slice(j + '</script>'.length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(`${ROOT}/site/sutra`, { recursive: true });
  writeFileSync(OUT, buildStatic());
  console.log(`wrote ${OUT}`);
}
