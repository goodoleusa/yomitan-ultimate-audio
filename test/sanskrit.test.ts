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

test('sources are cited fully, volunteer-encoded files are only excerpted, and what was not found is said', () => {
    for (const [id, s] of Object.entries<any>(d.sources)) {
        for (const k of ['author', 'title', 'site', 'url', 'accessed']) assert.ok(s[k], `${id}.${k}`);
        assert.match(s.url, /^https:\/\//);
    }
    assert.match(d.sources['sd-adya'].note, /短い抜粋/);
    assert.ok(d.notFound.some((x: string) => /Mahākālī/.test(x)) && d.notFound.some((x: string) => /Tārā/.test(x)));
});
