import { AutoRouter, error, IRequest } from 'itty-router';
import { router as audioRouter } from './routes/audio';
import { errorHandler } from './lib/logger';
import sutraPage from './pages/sutra.html';
import sutras from './pages/sutras.json';
import kanji from './pages/kanji.json';
import commentary from './pages/commentary.json';
import sutraUi from './pages/sutra.ui.js';
import zen from './pages/zen.json';
import sanskrit from './pages/sanskrit.json';
import saJs from './pages/sa.js';
import shakyoJs from './pages/shakyo.js';
import strokes from './pages/strokes.json';
import alcove from './pages/zen/alcove.webp';
import teahouse from './pages/zen/teahouse.webp';

const ZEN_FILES: Record<string, ArrayBuffer> = { 'alcove.webp': alcove, 'teahouse.webp': teahouse };

const router = AutoRouter({ catch: errorHandler });

router
    .get('/audio/*', audioRouter.fetch)
    .get('/sutra', () => new Response(sutraPage, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
    .get('/sutra/sutras.json', () => Response.json(sutras))
    .get('/sutra/kanji.json', () => Response.json(kanji))
    .get('/sutra/commentary.json', () => Response.json(commentary))
    .get('/sutra/zen.json', () => Response.json({ ...zen, images: zen.images.map((i) => ({ ...i, src: `/sutra/zen/${i.file}` })) }))
    .get('/sutra/zen/:file', ({ params }) => (ZEN_FILES[params.file] ? new Response(ZEN_FILES[params.file], { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=86400' } }) : error(404)))
    .get('/sutra/sanskrit.json', () => Response.json(sanskrit))
    .get('/sutra/sa.js', () => new Response(saJs, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }))
    .get('/sutra/shakyo.js', () => new Response(shakyoJs, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }))
    .get('/sutra/strokes.json', () => Response.json(strokes))
    .get('/sutra/ui.js', () => new Response(sutraUi, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } }))
    .all('*', () => error(400));

export default router;
