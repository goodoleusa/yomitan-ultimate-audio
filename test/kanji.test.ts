// The tap-for-readings popup reads one bundled file (no outside call at runtime): every kanji in the chant texts must be in it,
// with its on and kun readings and English meanings from KANJIDIC2, and the licence credit must travel with the data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const sutras = read('../src/pages/sutras.json');
const kanji = read('../src/pages/kanji.json');
const isKanji = (c: string) => /\p{Script=Han}/u.test(c);

test('every kanji in every chant line has a KANJIDIC2 entry with readings and meanings', () => {
    const missing = new Set<string>();
    for (const s of sutras.sutras) for (const l of s.lines) for (const c of l.chars.replace(/[|/]/g, '')) {
        if (!isKanji(c)) continue;
        const e = kanji.chars[c];
        if (!e || !(e.on?.length || e.kun?.length) || !e.m?.length) missing.add(c);
    }
    assert.deepEqual([...missing], []);
});

test('the credit names KANJIDIC2, the EDRDG and the CC BY-SA licence with links', () => {
    assert.match(kanji.credit.name, /KANJIDIC2/);
    assert.match(kanji.credit.holder, /Electronic Dictionary Research and Development Group/);
    assert.match(kanji.credit.license, /CC BY-SA/);
    assert.match(kanji.credit.url, /^https:\/\/www\.edrdg\.org\//);
    assert.match(kanji.credit.licenseUrl, /^https:\/\//);
});

test('the bundle holds only the kanji the texts use (small enough to inline)', () => {
    const used = new Set<string>();
    for (const s of sutras.sutras) for (const l of s.lines) for (const c of l.chars.replace(/[|/]/g, '')) if (isKanji(c)) used.add(c);
    assert.deepEqual(Object.keys(kanji.chars).sort(), [...used].sort());
    assert.ok(JSON.stringify(kanji).length < 120_000);
});

test('where KANJIDIC2 has no English meaning, the page\'s own gloss is marked as such, and only there', () => {
    const page = Object.entries<any>(kanji.chars).filter(([, e]) => e.mSrc === 'page').map(([c]) => c).sort();
    assert.deepEqual(page, ['睺', '磲', '蚖']);
});
