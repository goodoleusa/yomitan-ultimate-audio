// Devanagari <-> IAST, akṣara segmentation and conjunct breakdown: the engine under the Sanskrit reading practice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const sa = createRequire(import.meta.url)('../src/pages/sa.js');

test('IAST to Devanagari: vowels, matras, conjuncts, final consonants, anusvara and visarga', () => {
    const cases: [string, string][] = [
        ['gate gate pāragate pārasaṃgate bodhi svāhā', 'गते गते पारगते पारसंगते बोधि स्वाहा'],
        ['rūpaṃ śūnyatā', 'रूपं शून्यता'], ['tad yathā', 'तद् यथा'], ['duḥkha', 'दुःख'], ['kṣaya', 'क्षय'], ['jñānam', 'ज्ञानम्'],
        ['oṃ namo bhagavatyai', 'ॐ नमो भगवत्यै'], ['avalokiteśvaro', 'अवलोकितेश्वरो'], ['prajñāpāramitāyai', 'प्रज्ञापारमितायै'], ['ṛṣi', 'ऋषि'],
    ];
    for (const [i, d] of cases) assert.equal(sa.toDev(i), d, i);
});

test('Devanagari to IAST, the other way, including ॐ and the dandas dropped', () => {
    assert.equal(sa.toIast('प्रवक्ष्यामि आद्यास्तोत्रं महाफलम्'), 'pravakṣyāmi ādyāstotraṃ mahāphalam');
    assert.equal(sa.toIast('ॐ नम आद्यायै'), 'oṃ nama ādyāyai');
    assert.equal(sa.toIast('श‍ृणु वत्स'), 'śṛṇu vatsa', 'a zero-width joiner in the source does not matter');
    assert.equal(sa.toIast('काली कपालिनी कान्ता कामदा कामसुन्दरी'), 'kālī kapālinī kāntā kāmadā kāmasundarī');
});

test('the two directions agree on every word we ship', () => {
    for (const w of ['bhagavatyai', 'ārya', 'śāriputra', 'saṃskāra', 'vijñānam', 'cakṣuḥ', 'spraṣṭavya', 'nirvāṇa', 'tryadhva', 'anuttarāṃ', 'mantraḥ', 'svabhāva', 'kṣayo'])
        assert.equal(sa.toIast(sa.toDev(w)), w, w);
});

test('akṣara segmentation keeps a conjunct whole and gives IAST for each akṣara', () => {
    const a = sa.aksaras('प्रवक्ष्यामि');
    assert.deepEqual(a.map((x: any) => x.dev), ['प्र', 'व', 'क्ष्या', 'मि']);
    assert.deepEqual(a.map((x: any) => x.iast), ['pra', 'va', 'kṣyā', 'mi']);
    assert.deepEqual(sa.aksaras('तद्').map((x: any) => x.dev), ['त', 'द्']);
    assert.deepEqual(sa.aksaras('संगते').map((x: any) => x.dev), ['सं', 'ग', 'ते']);
    assert.deepEqual(sa.aksaras('दुःख').map((x: any) => x.dev), ['दुः', 'ख']);
});

test('conjunct breakdown: क्ष = k + ṣa; क्ष्या = k + ṣ + yā; a single akṣara has none', () => {
    assert.deepEqual(sa.breakdown('क्ष'), { dev: 'क्ष', parts: ['k', 'ṣa'], text: 'क्ष = k + ṣa' });
    assert.equal(sa.breakdown('क्ष्या').text, 'क्ष्या = k + ṣ + yā');
    assert.equal(sa.breakdown('ज्ञा').text, 'ज्ञा = j + ñā');
    assert.equal(sa.breakdown('स्वा').text, 'स्वा = s + vā');
    assert.equal(sa.breakdown('का'), null);
});
