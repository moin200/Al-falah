import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './server/db.ts';
import { initRealtime } from './server/realtime.ts';
import { adminRouter } from './server/routes/admin.ts';
import { publicRouter } from './server/routes/public.ts';
import { apiRateLimiter, configureSecurityMiddleware } from './server/security.ts';

dotenv.config();

async function startServer(): Promise<void> {
  initDatabase();

  const app = express();
  const httpServer = http.createServer(app);

  configureSecurityMiddleware(app);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter);

  // API routes
  app.use('/api', publicRouter);
  app.use('/api/admin', adminRouter);

  // Unknown API routes must return JSON 404 (not SPA HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // WebSocket server on /ws attached to HTTP server
  initRealtime(httpServer);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Falah Restaurant server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
