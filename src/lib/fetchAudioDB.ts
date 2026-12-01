import { StatusError } from 'itty-router';

export async function fetchAudioDB(source: string, file: string, env: Env): Promise<Blob> {
    const key = `${source}_files/${file}`;
    // Local mode: audio files straight from the downloaded data/ folder served over localhost,
    // instead of copying hundreds of thousands of files into the emulated R2 bucket.
    const localBase = (env as any).LOCAL_AUDIO_BASE_URL as string | undefined;
    if (localBase) {
        const r = await fetch(`${localBase.replace(/\/+$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`);
        if (!r.ok) {
            throw new StatusError(404, 'File not found');
        }
        return r.blob();
    }
    const R2Response = await env.yomitan_audio_r2_bucket.get(key);

    if (!R2Response) {
        throw new StatusError(404, 'File not found');
    }

    const mp3file = await R2Response.blob();

    return mp3file;
}

export async function fetchAudioTTS(tts_identifier: string, env: Env, ext: 'mp3' | 'wav' = 'mp3'): Promise<Blob | null> {
    const key = `tts_files/${tts_identifier}.${ext}`;
    const object = await env.yomitan_audio_r2_bucket.get(key);

    if (!object) {
        return null;
    }

    const mp3file = await object.blob();

    return mp3file;
}

export async function saveAudioTTS(tts_identifier: string, mp3: Blob, env: Env, ext: 'mp3' | 'wav' = 'mp3'): Promise<boolean> {
    const key = `tts_files/${tts_identifier}.${ext}`;
    await env.yomitan_audio_r2_bucket.put(key, mp3);
    return true;
}
