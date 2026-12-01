// Run: npm test  (node --experimental-strip-types --test test/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAquesKana, morae, toKatakana } from '../src/lib/kana.ts';

test('hiragana becomes katakana', () => {
    assert.equal(toKatakana('はし'), 'ハシ');
});

test('small kana join the mora before them', () => {
    assert.deepEqual(morae('キョウ'), ['キョ', 'ウ']);
    assert.deepEqual(morae('ギャテイ'), ['ギャ', 'テ', 'イ']);
});

test('a mark already after a whole mora is kept', () => {
    assert.equal(toAquesKana("ハ'シ"), "ハ'シ");
    assert.equal(toAquesKana("ハシ'"), "ハシ'");
});

test('a mark inside a mora moves to the end of that mora', () => {
    assert.equal(toAquesKana("キ'ョウ"), "キョ'ウ");
});

test('no drop (heiban) gets the mark at the end', () => {
    assert.equal(toAquesKana('サクラ'), "サクラ'");
    assert.equal(toAquesKana('さくら'), "サクラ'");
});

test('non-kana input is refused, never sent to VOICEVOX', () => {
    assert.equal(toAquesKana('橋'), null);
    assert.equal(toAquesKana(''), null);
    assert.equal(toAquesKana("'"), null);
});
