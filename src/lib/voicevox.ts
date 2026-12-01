// VOICEVOX backend: free, offline Japanese TTS with a localhost HTTP API (default http://127.0.0.1:50021).
// Word audio: the pitch string drives the accent through /accent_phrases?is_kana=true.
// Chant audio: monotone (intonationScale 0), one beat per character, a rest at each phrase break.
import { StatusError } from 'itty-router';
import { log } from './logger';
import { morae, toAquesKana, toKatakana } from './kana';

export interface VoicevoxEnv {
    VOICEVOX_URL?: string;
    VOICEVOX_SPEAKER?: string;
    VOICEVOX_CHANT_SPEAKER?: string;
}

const DEFAULT_URL = 'http://127.0.0.1:50021';
const DEFAULT_SPEAKER = '2'; // 四国めたん ノーマル; any id from GET /speakers works
const DEFAULT_CHANT_SPEAKER = '13'; // 青山龍星 ノーマル: low, steady, suits chanting

function base(env: VoicevoxEnv): string {
    return (env.VOICEVOX_URL || DEFAULT_URL).replace(/\/+$/, '');
}

async function call(env: VoicevoxEnv, path: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
        response = await fetch(`${base(env)}${path}`, { method: 'POST', ...init });
    } catch (e) {
        log('error', 'voicevox_unreachable', `VOICEVOX is not reachable at ${base(env)}`, { path });
        throw new StatusError(502, `VOICEVOX is not reachable at ${base(env)}: start the VOICEVOX engine.`);
    }
    if (!response.ok) {
        const text = await response.text();
        log('error', 'voicevox_failed', `VOICEVOX ${path} returned ${response.status}`, { path, status: response.status, text });
        throw new StatusError(response.status, `VOICEVOX ${path} failed.`);
    }
    return response;
}

async function audioQuery(env: VoicevoxEnv, text: string, speaker: string): Promise<any> {
    const r = await call(env, `/audio_query?text=${encodeURIComponent(text)}&speaker=${speaker}`);
    return r.json();
}

async function synthesize(env: VoicevoxEnv, query: any, speaker: string): Promise<Blob> {
    const r = await call(env, `/synthesis?speaker=${speaker}`, {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(query),
    });
    return r.blob();
}

/** One word: the pitch string sets the accent; with no pitch VOICEVOX estimates it from the reading. */
export async function generateVoicevoxWord(term: string, reading: string, pitch: string, env: VoicevoxEnv): Promise<Blob> {
    const speaker = env.VOICEVOX_SPEAKER || DEFAULT_SPEAKER;
    const query = await audioQuery(env, reading || term, speaker);
    const kana = pitch ? toAquesKana(pitch) : null;
    if (kana) {
        const r = await call(env, `/accent_phrases?text=${encodeURIComponent(kana)}&speaker=${speaker}&is_kana=true`);
        query.accent_phrases = await r.json();
    }
    log('info', 'generated_new_tts', `VOICEVOX audio for ${term} (${reading}) pitch ${pitch || 'estimated'}`, { term, reading, pitch, kana });
    return synthesize(env, query, speaker);
}

/**
 * A chant line. `units` is the line as beat units: characters separated by "|", phrases by "/",
 * e.g. "かん|じ|ざい|ぼ|さつ/ぎょう|じん". Each unit (one kanji's reading) lasts one beat;
 * each phrase break is a one-beat rest. When VOICEVOX splits the morae differently than expected,
 * the line still plays, at the speed the bpm implies, and the response says so in a header.
 */
export async function generateVoicevoxChant(units: string, bpm: number, env: VoicevoxEnv): Promise<{ audio: Blob; aligned: boolean }> {
    const speaker = env.VOICEVOX_CHANT_SPEAKER || DEFAULT_CHANT_SPEAKER;
    const beat = 60 / Math.min(Math.max(bpm || 90, 40), 200);
    const phrases = units.split('/').map((p) => p.split('|').filter(Boolean));
    const text = phrases.map((p) => p.join('')).join('、');
    const query = await audioQuery(env, text, speaker);
    query.intonationScale = 0;
    query.prePhonemeLength = 0.2;
    query.postPhonemeLength = beat;

    const expected = phrases.flat().map((u) => morae(toKatakana(u)).length);
    const got = query.accent_phrases.flatMap((ap: any) => ap.moras);
    const aligned = got.length === expected.reduce((a, b) => a + b, 0);
    if (aligned) {
        let i = 0;
        for (const n of expected) {
            for (let k = 0; k < n; k++, i++) {
                const m = got[i];
                const c = m.consonant_length || 0;
                m.vowel_length = Math.max(beat / n - c, 0.04);
            }
        }
        for (const ap of query.accent_phrases) {
            if (ap.pause_mora) ap.pause_mora.vowel_length = beat;
        }
    } else {
        const natural = got.reduce((s: number, m: any) => s + (m.consonant_length || 0) + m.vowel_length, 0);
        query.speedScale = Math.min(Math.max(natural / (expected.length * beat), 0.5), 2);
    }
    return { audio: await synthesize(env, query, speaker), aligned };
}
