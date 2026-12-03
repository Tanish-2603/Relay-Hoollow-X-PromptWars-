import { Hono } from 'hono';
import { HttpError, rateLimit } from './auth.js';
import { ipOf } from './routes/helpers.js';
import { ensureSchema } from './bootstrap.js';
import { authRoutes } from './routes/auth.js';
import { caseRoutes } from './routes/cases.js';
import { adminRoutes, analyticsRoutes, health, shareRoutes } from './routes/misc.js';

const app = new Hono();

function securityHeaders(c) {
  // Asset responses from env.ASSETS have immutable headers, so copy them.
  const headers = new Headers(c.res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), geolocation=(), payment=(), microphone=(self)');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://cloudflareinsights.com; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  );
  c.res = new Response(c.res.body, { status: c.res.status, statusText: c.res.statusText, headers });
}

app.use('*', async (c, next) => {
  await next();
  securityHeaders(c);
});

app.use('/api/*', async (c, next) => {
  await ensureSchema(c.env);
  const limited = rateLimit(c.env, `api:${ipOf(c)}`, 400, 60_000);
  if (limited) {
    return c.json(
      { error: { code: 'RATE_LIMITED', message: `Too many requests. Try again in ${limited}s.` } },
      429,
    );
  }
  await next();
});

app.get('/api/health', health);
app.route('/api/auth', authRoutes);
app.route('/api/cases', caseRoutes);
app.route('/api/analytics', analyticsRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/share', shareRoutes);

app.all('/api/*', (c) => c.json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } }, 404));

// Everything else is the built React app.
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((err, c) => {
  if (err?.name === 'ZodError' || Array.isArray(err?.issues)) {
    const fields = {};
    for (const issue of err.issues ?? []) fields[(issue.path ?? []).join('.') || 'form'] = issue.message;
    return c.json(
      { error: { code: 'VALIDATION', message: Object.values(fields)[0] || 'Check the highlighted fields.', fields } },
      400,
    );
  }
  if (err instanceof HttpError) {
    return c.json({ error: { code: err.code, message: err.message } }, err.status);
  }
  console.error('[relay-worker] unhandled', err);
  return c.json(
    { error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side. Your note was not lost — try again.' } },
    500,
  );
});

export default app;
