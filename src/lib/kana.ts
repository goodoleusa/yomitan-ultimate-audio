// Pure kana helpers for the VOICEVOX backend. No imports, no I/O: tested directly with
// `node --experimental-strip-types --test test/` (see package.json "test").
//
// The pitch strings in this worker are katakana with an apostrophe after the accent nucleus
// (e.g. "ハシ'"), the same AquesTalk-style notation VOICEVOX accepts at
// POST /accent_phrases?is_kana=true. Two differences need fixing before VOICEVOX takes it:
//   1. a mark may land inside a mora (between キ and ョ); it must sit after the whole mora;
//   2. VOICEVOX needs one mark per phrase; a word with no drop (heiban) gets the mark at the end,
//      which sounds identical to heiban when the word is said on its own.

const SMALL_KANA = new Set([...'ャュョァィゥェォヮャュョ']);

/** Katakana from hiragana; other characters pass through unchanged. */
export function toKatakana(text: string): string {
    return [...text].map((c) => {
        const code = c.charCodeAt(0);
        return code >= 0x3041 && code <= 0x3096 ? String.fromCharCode(code + 0x60) : c;
    }).join('');
}

/** Split katakana into morae: a base kana plus any small kana that follow it. */
export function morae(kana: string): string[] {
    const out: string[] = [];
    for (const c of [...kana]) {
        if (SMALL_KANA.has(c) && out.length > 0) {
            out[out.length - 1] += c;
        } else {
            out.push(c);
        }
    }
    return out;
}

/** True when the text is only kana (hiragana, katakana, prolonged mark) plus accent marks. */
export function isKanaText(text: string): boolean {
    return text.length > 0 && /^[ぁ-ゖァ-ヺー']+$/.test(text);
}

/**
 * A pitch string ("ハシ'", "キ'ョウ", "サクラ") as VOICEVOX kana: katakana, exactly one mark,
 * placed after a whole mora. Returns null when the input is not kana (VOICEVOX would refuse it).
 */
export function toAquesKana(pitch: string): string | null {
    const kata = toKatakana(pitch.trim());
    if (!isKanaText(kata)) {
        return null;
    }
    const markAt = kata.indexOf("'");
    const bare = kata.replaceAll("'", '');
    if (bare.length === 0) {
        return null;
    }
    const ms = morae(bare);
    if (markAt < 0) {
        return ms.join('') + "'";
    }
    // count the bare characters before the mark, then round up to the end of that mora
    let seen = 0;
    let moraIndex = 0;
    for (; moraIndex < ms.length; moraIndex++) {
        seen += [...ms[moraIndex]].length;
        if (seen >= [...kata.slice(0, markAt)].length) {
            break;
        }
    }
    const head = ms.slice(0, moraIndex + 1).join('');
    const tail = ms.slice(moraIndex + 1).join('');
    return head + "'" + tail;
}
