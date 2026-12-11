import express from 'express';
import { createApiRouter } from '../server/routes.ts';

const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Reconstruct original /api/* path when routed via Vercel rewrite (?__vercel_path=$1)
app.use((req, _res, next) => {
  const rawPath = req.query.__vercel_path;
  if (typeof rawPath === 'string') {
    const urlObj = new URL(req.url, 'http://localhost');
    urlObj.searchParams.delete('__vercel_path');
    const qs = urlObj.searchParams.toString();
    const cleanPath = rawPath.replace(/^\/+/, '');
    req.url = cleanPath ? `/api/${cleanPath}${qs ? `?${qs}` : ''}` : `/api${qs ? `?${qs}` : ''}`;
  }
  next();
});

app.use('/api', createApiRouter());

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

export default app;
