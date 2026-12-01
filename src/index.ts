import { AutoRouter, error, IRequest } from 'itty-router';
import { router as audioRouter } from './routes/audio';
import { errorHandler } from './lib/logger';
import sutraPage from './pages/sutra.html';
import sutras from './pages/sutras.json';

const router = AutoRouter({ catch: errorHandler });

router
    .get('/audio/*', audioRouter.fetch)
    .get('/sutra', () => new Response(sutraPage, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
    .get('/sutra/sutras.json', () => Response.json(sutras))
    .all('*', () => error(400));

export default router;
