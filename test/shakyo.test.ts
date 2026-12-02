// 写経 tracing: the stroke data is KanjiVG's for every character it has (credited), and the pure judge, ink, progress and sheet in shakyo.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
// @ts-ignore plain .mjs build module
import { used } from '../scripts/build-kanji.mjs';
// @ts-ignore plain .mjs build module
import { strokesOf } from '../scripts/build-strokes.mjs';

const sk = createRequire(import.meta.url)('../src/pages/shakyo.js');
const strokes = JSON.parse(readFileSync(new URL('../src/pages/strokes.json', import.meta.url), 'utf8'));
const sutras = JSON.parse(readFileSync(new URL('../src/pages/sutras.json', import.meta.url), 'utf8'));
const heart = sutras.sutras.find((s: any) => s.id === 'heart');
const jitter = (pts: number[][], a: number) => pts.map(([x, y], i) => [x + a * Math.sin(i * 1.7), y + a * Math.cos(i * 2.3)]);

test('stroke data: every character the texts use has KanjiVG strokes or is named missing, and the Heart Sutra is complete', () => {
    const chars = used(sutras);
    for (const ch of chars) assert.ok(strokes.chars[ch] || strokes.missing.includes(ch), `${ch}: strokes or named missing`);
    assert.deepEqual(Object.keys(strokes.chars).filter((c) => !chars.includes(c)), [], 'no character the texts do not use');
    for (const { ch } of sk.charsOf(heart)) assert.ok(strokes.chars[ch], `heart ${ch}: has strokes`);
    assert.equal(strokes.chars['観'].length, 18); assert.equal(strokes.chars['一'].length, 1); assert.equal(strokes.chars['心'].length, 4);
    for (const k of ['name', 'holder', 'license', 'url', 'licenseUrl']) assert.ok(strokes.credit[k], `credit.${k}`);
    assert.equal(strokes.credit.license, 'CC BY-SA 3.0');
});

test('build-strokes reads the strokes of a KanjiVG file in stroke order, whatever the nesting', () => {
    const svg = '<g id="kvg:04e00"><g><path id="kvg:04e00-s2" d="M2,2c1,1 2,2 3,3"/></g><path id="kvg:04e00-s1" kvg:type="㇐" d="M1,1L5,5"/><path id="kvg:04e00-s10" d="M9,9"/></g>';
    assert.deepEqual(strokesOf(svg), ['M1,1L5,5', 'M2,2c1,1 2,2 3,3', 'M9,9']);
});

test('parse: absolute and relative cubics, smooth curves and lines land where the path says', () => {
    const p = sk.parse('M10,10c0,0 10,0 10,0s10,0 10,0L40,10l0,10');
    assert.deepEqual(p[0], [10, 10]);
    assert.deepEqual(p[8].map(Math.round), [20, 10]);
    assert.deepEqual(p[16].map(Math.round), [30, 10]);
    assert.deepEqual(p.at(-2), [40, 10]); assert.deepEqual(p.at(-1), [40, 20]);
    assert.equal(Math.round(sk.length(sk.parse('M0,0C0,0 30,0 30,0'))), 30);
    assert.equal(sk.resample([[0, 0], [24, 0]], 25).length, 25);
    assert.deepEqual(sk.resample([[5, 5]], 3), [[5, 5], [5, 5], [5, 5]]);
});

test('judge: each Heart Sutra stroke, traced with a wobble, passes as itself; reversed passes and says so; a far stroke fails', () => {
    for (const ch of new Set(sk.charsOf(heart).map((c: any) => c.ch))) {
        let state = { n: 0 };
        strokes.chars[ch].forEach((d: string, i: number) => {
            const r = sk.trace(state, jitter(sk.parse(d), 2.5), strokes.chars[ch]);
            assert.equal(r.verdict.kind, 'ok', `${ch} stroke ${i + 1}: ${JSON.stringify(r.verdict)}`);
            assert.equal(r.verdict.done, i === strokes.chars[ch].length - 1);
            state = r.state;
        });
    }
    const one = sk.parse(strokes.chars['一'][0]);
    const rev = sk.match([...one].reverse(), one);
    assert.equal(rev.ok, true); assert.equal(rev.rev, true);
    assert.equal(sk.match(one.map(([x, y]) => [x, y + 40]), one).ok, false, 'forty units off is not a trace');
});

test('judge: a stroke out of order names the one it matched, a tap does not pass for a long stroke, a dot takes a tap', () => {
    const s = strokes.chars['三'];
    const r = sk.trace({ n: 0 }, sk.parse(s[2]), s);
    assert.deepEqual([r.verdict.kind, r.verdict.other, r.state.n], ['order', 2, 0]);
    const mid = sk.resample(sk.parse(s[2]), 3)[1];
    assert.equal(sk.trace({ n: 2 }, [mid], s).verdict.kind, 'miss');
    const dot = strokes.chars['心'][0], at = sk.resample(sk.parse(dot), 3)[1];
    assert.equal(sk.trace({ n: 0 }, [at, [at[0] + 2, at[1] + 2]], strokes.chars['心']).verdict.kind, 'ok');
    const free = sk.trace({ n: 1 }, [[1, 1], [9, 9]], undefined);
    assert.deepEqual([free.verdict.kind, free.state.n], ['free', 2]);
});

test('ink packs small and unpacks to whole grid points inside the box', () => {
    const pts = jitter(sk.parse(strokes.chars['観'][2]), 1);
    const s = sk.pack(pts), back = sk.unpack(s);
    assert.match(s, /^\d+,\d+( \d+,\d+)+$/);
    assert.ok(back.length >= 2 && back.length <= 32);
    assert.ok(sk.match(back, sk.parse(strokes.chars['観'][2])).ok, 'the packed stroke still traces its model');
    assert.ok(back.flat().every((v: number) => v >= 0 && v <= sk.GRID));
    assert.equal(sk.pack([[-5, 200], [-5, 200]]), '0,109 0,109');
});

test('progress: characters in reading order with their line and cell, columns of seventeen, junk storage becomes a fresh sheet', () => {
    const chars = sk.charsOf(heart);
    assert.equal(chars.length, heart.lines.reduce((n: number, l: any) => n + l.chars.replace(/[|/]/g, '').length, 0));
    assert.deepEqual(chars[0], { ch: '摩', p: 0, c: 0 });            // the title line opens the text
    assert.deepEqual(chars.find((c: any) => c.ch === '観'), { ch: '観', p: 1, c: 0 });
    assert.deepEqual(sk.column(20, chars.length), Array.from({ length: 17 }, (_, k) => 17 + k));
    assert.equal(sk.column(chars.length - 1, chars.length).at(-1), chars.length - 1);
    assert.deepEqual(sk.clean('nope', chars.length), { at: 0, ink: {}, done: {}, finished: null });
    assert.equal(sk.clean({ at: 9999 }, chars.length).at, 0);
    const prog = sk.clean({ at: 3, done: { 0: 1, 1: 1 } }, chars.length);
    assert.deepEqual(sk.summary(chars, prog), { done: 2, total: chars.length, next: 2, complete: false });
});

test('sheet: title column, the ink in columns of seventeen right to left, the date, and the same bytes every time', () => {
    const chars = sk.charsOf(heart), ink: any = {}, done: any = {};
    chars.forEach((c: any, i: number) => { ink[i] = strokes.chars[c.ch].map((d: string) => sk.pack(sk.parse(d))); done[i] = 1; });
    const prog = sk.clean({ ink, done }, chars.length);
    const a = sk.sheetSvg(heart, chars, prog, '2026-12-02'), b = sk.sheetSvg(heart, chars, prog, '2026-12-02');
    assert.equal(a, b);
    assert.match(a, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 \d+ \d+"/);
    assert.equal((a.match(/<g transform=/g) || []).length, chars.length);
    for (const ch of heart.title) assert.ok(a.includes(`>${ch}</text>`), `title ${ch}`);
    const cols = Math.ceil(chars.length / 17), x0 = +a.match(/translate\(([\d.]+) /)![1], xs = [...a.matchAll(/translate\(([\d.]+) /g)].map((m) => +m[1]);
    assert.ok(xs[17] < x0 && xs[16] === x0, 'the eighteenth character starts the next column, to the left');
    assert.equal(new Set(xs).size, cols);
    assert.equal(sk.sheetSvg(heart, chars, sk.clean({}, chars.length), '').includes('<g transform='), false, 'an untraced sheet is blank paper');
    const long = sutras.sutras.find((s: any) => s.id === 'kannon-fumon');
    const ls = sk.sheetSvg(long, sk.charsOf(long), sk.clean({}, 1), '2026-12-02'), H = +ls.match(/viewBox="0 0 \d+ (\d+)"/)![1];
    const ys = [...ls.matchAll(/<text x="[\d.]+" y="(\d+)" font-size/g)].map((m) => +m[1]);
    assert.ok(Math.max(...ys) < H - 109 / 2, 'a long title fits its column');
});
