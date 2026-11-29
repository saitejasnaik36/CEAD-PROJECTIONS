/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import { errorHandler, notFoundApiHandler } from './middleware/errorHandler';
import { createAiRouter } from './routes/ai';
import { createProjectionsRouter } from './routes/projections';
import { createSavedRouter } from './routes/saved';
import { isGeminiConfigured } from './services/geminiService';
import { ProjectionStorage } from './services/storage';

export interface CreateAppOptions {
  storage?: ProjectionStorage;
  distDir?: string;
  corsOrigin?: string;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const storage = options.storage ?? new ProjectionStorage();
  const distDir = options.distDir ?? path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const allowedOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';

  app.disable('x-powered-by');

  // Security headers and CORS
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cead-projections-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      capabilities: {
        deterministicEngine: true,
        exports: ['svg', 'dxf'],
        persistence: 'json-file',
        geminiConfigured: isGeminiConfigured(),
        liveVoiceWebSocket: true,
      },
    });
  });

  app.use('/api', createProjectionsRouter());
  app.use('/api', createSavedRouter(storage));
  app.use('/api', createAiRouter());

  // Unmatched /api routes always return structured JSON 404
  app.use('/api', notFoundApiHandler);

  // Serve built frontend assets without modifying any frontend files
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      if (fs.existsSync(distIndexPath)) {
        res.sendFile(distIndexPath);
        return;
      }
      next();
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'cead-projections-backend',
        status: 'ok',
        message:
          'CAED Projections Node.js API is running. Run "npm run build" to also serve the frontend from dist/.',
        endpoints: [
          'GET /api/health',
          'GET /api/samples',
          'GET /api/samples/:id',
          'POST /api/parse',
          'POST /api/solve',
          'POST /api/export/svg',
          'POST /api/export/dxf',
          'GET /api/projections',
          'POST /api/projections',
          'GET /api/projections/:id',
          'PATCH /api/projections/:id',
          'DELETE /api/projections/:id',
          'POST /api/ai/parse',
          'POST /api/ai/explain',
        ],
      });
    });
  }

  app.use(errorHandler);

  return app;
}
