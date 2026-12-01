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
  const i = html.lastIndexOf('<script>');
  const j = html.lastIndexOf('</script>');
  if (i < 0 || j < i) throw new Error('sutra.html has no player script to replace');
  return html.slice(0, i) + `<script type="application/json" id="sutras">${data}</script>\n<script>\n${player}</script>` + html.slice(j + '</script>'.length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(`${ROOT}/site/sutra`, { recursive: true });
  writeFileSync(OUT, buildStatic());
  console.log(`wrote ${OUT}`);
}
