// The commentaries: eight schools, quotes only from named sources with a citation, a school without a source says so, and the
// bibliography lists every source. Quotes were checked verbatim against each page's text on the accessed date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const c = read('../src/pages/commentary.json');
const sutras = read('../src/pages/sutras.json');
const SCHOOLS = ['tendai', 'shingon', 'jodo', 'shinshu', 'rinzai', 'soto', 'obaku', 'nichiren'];

test('the eight schools, in the operator\'s order, with Japanese and English names', () => {
    assert.deepEqual(c.schools.map((s: any) => s.id), SCHOOLS);
    for (const s of c.schools) assert.ok(s.ja && s.en);
});

test('every sutra has passages that tile its lines exactly, with stable ids', () => {
    for (const s of sutras.sutras) {
        const secs = c.sutras[s.id].sections;
        let next = 0;
        for (const sec of secs) { assert.equal(sec.from, next, `${s.id} ${sec.id}`); assert.ok(sec.to >= sec.from); next = sec.to + 1; }
        assert.equal(next, s.lines.length, `${s.id}: passages cover every line`);
        assert.deepEqual(secs.map((x: any) => x.id), secs.map((_: any, i: number) => `s${i}`));
    }
});

test('every quote names a source that carries author, title, site, https url and the date it was read', () => {
    const used = new Set<string>();
    for (const [sid, sut] of Object.entries<any>(c.sutras)) for (const sec of sut.sections) {
        for (const [school, qs] of Object.entries<any>(sec.q || {})) {
            assert.ok(SCHOOLS.includes(school), `${sid}: unknown school ${school}`);
            assert.ok(qs.length <= 3, 'a few lines, not an article');
            for (const q of qs) {
                assert.ok(c.sources[q.source], `${sid}: unknown source ${q.source}`);
                assert.equal(c.sources[q.source].school, school, `${q.source} is quoted under its own school`);
                assert.ok(q.text.length <= 220, `${sid}: quote too long (${q.text.length})`);
                used.add(q.source);
            }
        }
        for (const q of sec.refs || []) { assert.ok(c.sources[q.source]); assert.ok(q.text.length <= 220); used.add(q.source); }
    }
    for (const [id, s] of Object.entries<any>(c.sources)) {
        for (const k of ['author', 'title', 'site', 'url', 'accessed']) assert.ok(s[k], `${id}.${k}`);
        assert.match(s.url, /^https:\/\//); assert.match(s.accessed, /^\d{4}-\d{2}-\d{2}$/);
        assert.ok(used.has(id), `${id} is listed but quoted nowhere`);
    }
});

test('a school with no source says so and nothing is invented: only schools with a sourced quote carry text', () => {
    assert.match(c.missing, /未収録/);
    const quoted: Record<string, Set<string>> = {};
    for (const [sid, sut] of Object.entries<any>(c.sutras)) for (const sec of sut.sections) for (const k of Object.keys(sec.q || {})) (quoted[sid] ||= new Set()).add(k);
    assert.deepEqual([...quoted['heart']].sort(), ['rinzai', 'shingon', 'soto', 'tendai']);
    assert.deepEqual([...quoted['kannon']].sort(), ['jodo', 'rinzai', 'shinshu']);
    assert.deepEqual([...quoted['lotus-jigage']].sort(), ['nichiren', 'rinzai', 'tendai']);
});

test('classical voices: each is the author\'s own work in the Taishō canon, quoted verbatim with chapter and T-volume locus, and the unsourced are named', () => {
    const want: Record<string, string> = { 'kukai-hiken': '空海', 'dogen-maka': '道元', 'eisai-kozen': '栄西', 'nichiren-kaimoku': '日蓮', 'saicho-gakusho': '最澄', 'honen-senchaku': '法然', 'shinran-wasan': '親鸞' };
    for (const [id, who] of Object.entries(want)) {
        const s = c.sources[id];
        assert.ok(s && s.classical, id); assert.ok(s.author.startsWith(who), `${id}: ${who}`);
        assert.match(s.url, /^https:\/\/21dzk\.l\.u-tokyo\.ac\.jp\/SAT2018\//); assert.match(s.title, /大正蔵 No\.\d{4}/); assert.ok(s.license);
    }
    let n = 0;
    for (const sut of Object.values<any>(c.sutras)) for (const sec of sut.sections) for (const qs of Object.values<any>(sec.q || {})) for (const q of qs) {
        if (!c.sources[q.source].classical) continue;
        n++; assert.match(q.loc, /^T\d{2}, \d+[abc]\d\d(–\d*[abc]?\d\d)?$/, q.loc); assert.ok(q.chapter, `${q.source}: chapter`);
        assert.ok(q.text.length <= 80, `${q.source}: a short quote`); assert.doesNotMatch(q.text, /[0-9０-９]/, 'no apparatus numbers inside a quote');
    }
    assert.equal(n, 10);
    assert.ok(c.classicalNote && c.notSourced.some((x: string) => /白隠/.test(x)), 'Hakuin, not verified, is said so');
});
