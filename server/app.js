import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { db, ensureDbReady, getDbMode } from './db.js';
import authRoutes from './routes/auth.js';
import pagesRoutes from './routes/pages.js';
import notesRoutes from './routes/notes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');

export function createApp() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');

  if (isProd || process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1);
  }

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), interest-cohort=()'
    );
    if (isProd) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Basic origin check for state-changing API requests (CSRF defense-in-depth)
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return next();
    }

    const origin = req.headers.origin;
    if (!origin) return next();

    try {
      const originHost = new URL(origin).host;
      const reqHost = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() || req.headers.host;
      if (originHost === reqHost || allowedOrigins.includes(origin)) {
        return next();
      }
      // Allow Vite dev proxy in development
      if (!isProd && /^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/.test(originHost)) {
        return next();
      }
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    } catch {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
  });

  // Lazily ensure schema exists before any API call (handles serverless cold starts cleanly)
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureDbReady();
      return next();
    } catch (err) {
      console.error('Database initialization error:', err);
      return res.status(503).json({
        error: 'Database is temporarily unavailable. Please try again shortly.',
      });
    }
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute('SELECT 1');
      res.json({
        ok: true,
        database: getDbMode(),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Health check failed:', err);
      res.status(503).json({ ok: false, error: 'Database unreachable' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/pages', pagesRoutes);
  app.use('/api/notes', notesRoutes);

  // Unknown API endpoints return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  // Serve built frontend if present (production single-service hosting)
  if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: isProd ? '7d' : 0,
      })
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global error handler — never leak internal stack traces
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload is too large.' });
    }
    console.error('Unhandled API error:', err);
    return res.status(500).json({
      error: 'Something went wrong on the server. Please try again.',
    });
  });

  return app;
}

const app = createApp();
export default app;
