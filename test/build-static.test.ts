// The static sutra page is a build output of the worker page: same markup and styles, the data inlined,
// the device-voice player in place of the VOICEVOX one. The checked-in copy must equal a fresh build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore plain .mjs build module
import { buildStatic, ROOT } from '../scripts/build-static.mjs';

const built: string = buildStatic();

test('static page keeps the title and inlines every sutra', () => {
    assert.match(built, /<title>Sutra Chant Trainer<\/title>/);
    const m = built.match(/<script type="application\/json" id="sutras">([\s\S]*?)<\/script>/);
    assert.ok(m, 'inline data block');
    const ids = JSON.parse(m![1]).sutras.map((s: any) => s.id);
    assert.deepEqual(ids, ['heart', 'kannon', 'lotus-jigage', 'kannon-fumon']);
});

test('static page needs no server: no worker routes, device voice instead', () => {
    assert.ok(!built.includes('/audio/chant'));
    assert.ok(!built.includes('/audio/tts'));
    assert.ok(!built.includes("fetch('/sutra/sutras.json')"));
    assert.ok(built.includes('speechSynthesis'));
});

test('the reader features are inlined: ui script, readings, commentaries, no worker-only tag', () => {
    assert.ok(!built.includes('src="/sutra/ui.js"'));
    assert.ok(built.includes('window.SutraUI'));
    for (const id of ['kanji', 'commentary']) assert.match(built, new RegExp(`<script type="application/json" id="${id}">`));
    assert.ok(!built.includes('googleapis'), 'no outside font or script call');
});

test('the data is the one sutras.json, byte for byte', () => {
    const raw = JSON.parse(readFileSync(new URL('../src/pages/sutras.json', import.meta.url), 'utf8'));
    const m = built.match(/id="sutras">([\s\S]*?)<\/script>/)!;
    assert.deepEqual(JSON.parse(m[1]), raw);
});

test('the checked-in site/sutra/index.html equals a fresh build', () => {
    assert.equal(readFileSync(`${ROOT}/site/sutra/index.html`, 'utf8'), built, 'run: npm run build:static');
});
