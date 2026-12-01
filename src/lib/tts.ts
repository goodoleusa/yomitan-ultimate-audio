// One door for word TTS: TTS_ENGINE picks the backend ("voicevox" or "polly").
// Back-compat: with TTS_ENGINE unset, AWS_POLLY_ENABLED=true still means Polly.
import { generateTTSAudio as generatePolly } from './awsPolly';
import { generateVoicevoxWord, VoicevoxEnv } from './voicevox';

export type TtsEngine = 'voicevox' | 'polly' | 'none';

export function ttsEngine(env: Env): TtsEngine {
    const chosen = String((env as any).TTS_ENGINE || '').toLowerCase();
    if (chosen === 'voicevox' || chosen === 'polly') return chosen;
    return (env as any).AWS_POLLY_ENABLED ? 'polly' : 'none';
}

/** File extension of the cached audio: VOICEVOX returns WAV, Polly MP3. */
export function ttsExtension(engine: TtsEngine): 'wav' | 'mp3' {
    return engine === 'voicevox' ? 'wav' : 'mp3';
}

export async function generateTTS(term: string, reading: string, pitch: string, env: Env): Promise<Blob> {
    const engine = ttsEngine(env);
    if (engine === 'voicevox') return generateVoicevoxWord(term, reading, pitch, env as unknown as VoicevoxEnv);
    return generatePolly(term, reading, pitch, env);
}
