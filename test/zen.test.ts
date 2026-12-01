// The meditate space's photographs: each file exists, is small, and carries author, licence and source for the credit shown with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const zen = JSON.parse(readFileSync(new URL('../src/pages/zen.json', import.meta.url), 'utf8'));

test('two photographs, each credited with author, licence, licence link and source link', () => {
    assert.deepEqual(zen.images.map((i: any) => i.id), ['alcove', 'teahouse']);
    for (const i of zen.images) {
        for (const k of ['title', 'author', 'license', 'licenseUrl', 'sourceUrl', 'alt', 'file']) assert.ok(i[k], `${i.id}.${k}`);
        assert.match(i.sourceUrl, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
        assert.match(i.licenseUrl, /^https:\/\//);
        assert.match(i.license, /^(CC0|CC BY(-SA)? \d\.\d|Public domain)$/);
        assert.ok(statSync(new URL(`../src/pages/zen/${i.file}`, import.meta.url)).size < 120_000, `${i.file} is small enough to inline`);
    }
});
