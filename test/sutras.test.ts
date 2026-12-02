// Every chant line must pair one reading with every character, phrase by phrase; a slip here
// would put the wrong furigana over a character and break the one-beat-per-character chant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../src/pages/sutras.json', import.meta.url), 'utf8'));

test('four texts: heart, kannon, lotus, and the full Kannon chapter after them (earlier anchors stay put)', () => {
    assert.deepEqual(data.sutras.map((s: any) => s.id), ['heart', 'kannon', 'lotus-jigage', 'kannon-fumon']);
});

for (const s of data.sutras) {
    test(`${s.id}: every character has exactly one on reading`, () => {
        for (const [i, line] of s.lines.entries()) {
            const cp = line.chars.split('/');
            const op = line.on.split('/');
            assert.equal(cp.length, op.length, `${s.id} line ${i}: phrase count`);
            cp.forEach((p: string, j: number) => {
                const c = p.split('|');
                const o = op[j].split('|');
                assert.equal(c.length, o.length, `${s.id} line ${i} phrase ${j}: ${p} vs ${op[j]}`);
                c.forEach((ch: string) => assert.equal([...ch].length, 1, `${s.id} line ${i}: unit ${ch} is one character`));
                o.forEach((r: string) => assert.match(r, /^[ぁ-ゖー]+$/, `${s.id} line ${i}: reading ${r} is hiragana`));
            });
            assert.ok(line.kun && line.kunKana, `${s.id} line ${i}: has both kun and kunKana`);
            assert.ok(line.en && line.en.length > 3, `${s.id} line ${i}: has an English translation`);
        }
    });
}

test('the Jigage is complete: 510 characters in 102 five-character phrases', () => {
    const s = data.sutras.find((x: any) => x.id === 'lotus-jigage');
    const phrases = s.lines.flatMap((l: any) => l.chars.split('/'));
    assert.equal(phrases.length, 102);
    assert.ok(phrases.every((p: string) => p.split('|').length === 5));
    assert.equal(phrases.join('').replaceAll('|', '').length, 510);
});

test('the Kannon-gyō is complete: 2062 characters in 425 phrases, the verse 104 five-character phrases from 世尊妙相具 to 是故応頂礼', () => {
    const s = data.sutras.find((x: any) => x.id === 'kannon-fumon');
    const phrases = s.lines.flatMap((l: any) => l.chars.split('/').map((p: string) => p.replaceAll('|', '')));
    assert.equal(phrases.length, 425);
    assert.equal(phrases.join('').length, 2062);
    const v0 = phrases.indexOf('世尊妙相具'), v1 = phrases.indexOf('是故応頂礼');
    assert.equal(v1 - v0 + 1, 104);
    assert.ok(phrases.slice(v0, v1 + 1).every((p: string) => p.length === 5));
    assert.equal(phrases[0], '爾時無尽意菩薩'); assert.equal(phrases.at(-1), '阿耨多羅三藐三菩提心');
    for (const l of s.lines) assert.match(l.kunKana, /^[ぁ-ゖー、。・]+$/, 'kunKana is kana only');
});
