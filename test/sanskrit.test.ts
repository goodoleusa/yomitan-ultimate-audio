// The Sanskrit layer's data: every quote is short and cited, the reading text is derived from the quote by sa.js, and nothing is claimed that is not sourced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const sa = createRequire(import.meta.url)('../src/pages/sa.js');
const d = JSON.parse(readFileSync(new URL('../src/pages/sanskrit.json', import.meta.url), 'utf8'));

test('each entry: short verbatim quote, reading text re-derived from it, a gloss, a known source', () => {
    for (const e of d.entries) {
        assert.ok(e.quote.length <= 80, `${e.id}: a short quote (${e.quote.length})`);
        assert.ok(d.sources[e.source], `${e.id}: source`);
        assert.ok(e.gloss.length > 5);
        const read = e.script === 'dev' ? sa.words(e.read || e.quote).join(' ') : sa.norm(e.quote).replace(/[-,;.!?]/g, ' ').replace(/\s+/g, ' ').trim();
        const dev = e.script === 'dev' ? read.replace(/‍/g, '') : sa.toDev(read);
        assert.equal(e.dev, e.script === 'dev' ? sa.words(dev).join(' ') : dev, `${e.id}: dev is derived`);
        assert.equal(e.iast, sa.toIast(e.dev), `${e.id}: iast is derived`);
        assert.doesNotMatch(e.dev, /[‌‍]/);
    }
});

test('Japanese first: only the four Heart Sutra entries hang on a passage, comparison stotras hang on none', () => {
    const placed = d.entries.filter((e: any) => e.where);
    assert.deepEqual(placed.map((e: any) => e.id), ['heart-open', 'heart-avalokita', 'heart-form', 'heart-mantra']);
    for (const e of d.entries.filter((x: any) => x.comparison)) assert.equal(e.where, null);
});

test('sources are cited fully (an operator upload names the file instead of a url), excerpts stay excerpts, and what was not found is said', () => {
    for (const [id, s] of Object.entries<any>(d.sources)) {
        for (const k of ['author', 'title', 'site', 'accessed']) assert.ok(s[k], `${id}.${k}`);
        if (s.held === 'operator upload') assert.match(s.site, /PDF/, `${id}: names the uploaded file`);
        else assert.match(s.url, /^https:\/\//, `${id}: url`);
    }
    assert.match(d.sources['sd-adya'].note, /短い抜粋/);
    for (const id of ['ws-adya', 'ws-kali', 'gretil-markp']) assert.ok(d.sources[id].license && d.sources[id].licenseUrl, `${id}: licence`);
    assert.ok(d.notFound.some((x: string) => /English meanings/.test(x)), 'the PDF translation is left out and said so');
    assert.ok(d.notFound.some((x: string) => /Tārā/.test(x)));
});

test('full texts: the Ādyā Stotram complete (opening, 20 verses, colophon) and the 1008 names of Kālī, every verse derived and cited', () => {
    const adya = d.texts.find((t: any) => t.id === 'adya'), kali = d.texts.find((t: any) => t.id === 'kali');
    assert.deepEqual(adya.verses.map((v: any) => v.n), [0, ...Array.from({ length: 20 }, (_, i) => i + 1), 'iti']);
    assert.match(adya.verses[1].iast, /^śṛṇu vatsa pravakṣyāmi ādyā stotraṃ mahāphalam yaḥ paṭhet/);
    for (const t of d.texts) {
        assert.ok(d.sources[t.source], `${t.id}: source`); for (const c of t.cross) assert.ok(d.sources[c], `${t.id}: cross ${c}`);
        for (const v of t.verses) {
            assert.equal(v.iast, sa.toIast(v.dev), `${t.id} ${v.n}: iast is derived from dev`);
            assert.doesNotMatch(v.dev, /[‌‍।॥0-9०-९]/, `${t.id} ${v.n}: no marks or numbers in the reading text`);
        }
    }
    const nums = kali.verses.flatMap((v: any) => v.names.map((x: any) => x[0]));
    assert.deepEqual(nums, Array.from({ length: 1008 }, (_, i) => i + 1), 'names 1..1008, each once, in order');
    assert.equal(kali.verses[0].names[5][1], 'Mahākālī');
    for (const v of kali.verses) {
        assert.equal(v.dev, sa.toDev(v.iast), `kali ${v.n}: dev is derived from the PDF's IAST`);
        assert.ok(['same', 'variant', 'differs', 'pdf-only'].includes(v.agree));
        if (v.agree === 'same' || v.agree === 'pdf-only') assert.equal(v.wsDev, undefined); else assert.ok(v.wsDev && v.ws, `kali ${v.n}: the Wikisource line is shown`);
    }
    assert.doesNotMatch(JSON.stringify(kali), /She Who/, 'no English from the PDF');
    assert.doesNotMatch(JSON.stringify(kali.verses.map((v: any) => v.iast)), /ṇd/, 'the PDF\'s lost ḍ is restored');
});
