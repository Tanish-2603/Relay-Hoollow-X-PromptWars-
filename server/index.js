import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, aiMode, ROOT } from './config.js';
import { db, initDb } from './db.js';
import { csrfGuard } from './auth.js';
import { authRouter } from './routes/auth.js';
import { casesRouter } from './routes/cases.js';
import { analyticsRouter, healthRouter } from './routes/analytics.js';
import { adminRouter } from './routes/admin.js';
import { shareRouter } from './routes/share.js';
import { rateLimit } from './rateLimit.js';
import { HttpError } from './util.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

// ── Security headers ─────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), geolocation=(), payment=(), microphone=(self)');
  res.set('Cross-Origin-Opener-Policy', 'same-origin');
  res.set('Cross-Origin-Resource-Policy', 'same-origin');
  if (config.isProd) {
    res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    );
  } else {
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws://127.0.0.1:5173 http://127.0.0.1:5173; frame-ancestors 'none'; base-uri 'self'",
    );
  }
  next();
});

app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));

// Request id helps correlate a friendly error with the server log.
app.use('/api', (req, res, next) => {
  req.id = crypto.randomUUID();
  res.set('X-Request-Id', req.id);
  next();
});

app.use('/api', rateLimit({ name: 'api', max: 400, windowMs: 60_000 }));

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/cases', csrfGuard, casesRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/admin', csrfGuard, adminRouter);
app.use('/api/share', shareRouter);
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'API route not found.')));

// ── Static SPA (production build) ────────────────────────────────────────────
const dist = path.join(ROOT, 'web', 'dist');
if (fs.existsSync(dist)) {
  app.use(
    express.static(dist, {
      index: false,
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) res.set('Cache-Control', 'no-store');
      },
    }),
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

// ── Errors ───────────────────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  if (err?.name === 'ZodError') {
    const fields = {};
    for (const issue of err.issues) fields[issue.path.join('.') || 'form'] = issue.message;
    return res.status(400).json({
      error: { code: 'VALIDATION', message: Object.values(fields)[0] || 'Check the highlighted fields.', fields },
    });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'That note or image is too large. Trim it and try again.' } });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  console.error(`[relay] ${req.method} ${req.originalUrl} failed (${req.id}):`, err);
  res.status(500).json({
    error: {
      code: 'SERVER_ERROR',
      message: 'Something went wrong on our side. Your note was not lost — try again.',
      requestId: req.id,
    },
  });
});

const SHUTDOWN_GRACE_MS = 10_000;

async function start() {
  await initDb();
  const server = app.listen(config.port, config.host, () => {
    console.log(`\n  Relay API   http://${config.host}:${config.port}`);
    console.log(`  Engine      ${aiMode()}${aiMode() === 'gemini' ? ` (${config.ai.geminiModel})` : ''}`);
    console.log(`  Database    ${path.relative(ROOT, config.dbPath)}`);
    if (!config.isProd) console.log('  Demo login  demo@relay.health / RelayDemo!2026\n');
  });

  // Stop accepting connections, let in-flight requests finish, then close the
  // SQLite handle so the WAL is checkpointed. A hard timer guarantees exit.
  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`[relay] ${signal} received, shutting down`);
    setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
    server.close(() => {
      try {
        db.close();
      } catch (err) {
        console.error('[relay] error closing database', err);
      }
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (process.env.RELAY_NO_LISTEN !== '1') {
  start().catch((err) => {
    console.error('[relay] failed to start', err);
    process.exit(1);
  });
}

process.on('unhandledRejection', (reason) => console.error('[relay] unhandled rejection', reason));
