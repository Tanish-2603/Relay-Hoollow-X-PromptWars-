import { Hono } from 'hono';
import {
  HttpError, assertCsrf, clearAuthCookies, createSession, currentUser, hashPassword, issueCsrf,
  publicUser, rateLimit, registerUser, requireUser, revokeSession, setCsrfCookie, verifyCredentials,
} from '../auth.js';
import { nowIso, recordAudit } from '../db.js';
import { ipOf, readJson } from './helpers.js';
import {
  loginSchema, onboardingSchema, passwordChangeSchema, signupSchema,
} from '../../shared/schemas.js';

export const authRoutes = new Hono();
authRoutes.get('/session', async (c) => {
  const csrf = issueCsrf();
  setCsrfCookie(c, csrf);
  const user = await currentUser(c.env, c);
  c.header('Cache-Control', 'no-store');
  return c.json({ user: publicUser(user), csrf });
});

authRoutes.post('/signup', async (c) => {
  assertCsrf(c, c.env);
  const limited = rateLimit(c.env, `signup:${ipOf(c)}`, 8, 60 * 60_000);
  if (limited) throw new HttpError(429, 'RATE_LIMITED', `Too many accounts from this address. Try again in ${limited}s.`);
  const data = signupSchema.parse(await readJson(c));
  const user = await registerUser(
    c.env,
    { ...data, passwordHash: await hashPassword(data.password) },
    ipOf(c),
  );
  await createSession(c.env, c, user);
  return c.json({ user: publicUser(user) }, 201);
});

authRoutes.post('/login', async (c) => {
  assertCsrf(c, c.env);
  const body = await readJson(c);
  const limited = rateLimit(c.env, `login:${ipOf(c)}:${String(body?.email || '').toLowerCase()}`, 8, 10 * 60_000);
  if (limited) throw new HttpError(429, 'RATE_LIMITED', `Too many sign-in attempts. Wait ${limited}s and try again.`);
  const { email, password: plain } = loginSchema.parse(body);
  const user = await verifyCredentials(c.env, email, plain);
  await createSession(c.env, c, user);
  await recordAudit(c.env, { userId: user.id, event: 'auth.login', ip: ipOf(c) });
  return c.json({ user: publicUser(user) });
});

authRoutes.post('/logout', async (c) => {
  assertCsrf(c, c.env);
  const user = await requireUser(c.env, c);
  await revokeSession(c.env, user.jti);
  await recordAudit(c.env, { userId: user.id, event: 'auth.logout', ip: ipOf(c) });
  clearAuthCookies(c);
  return c.json({ ok: true });
});

authRoutes.post('/onboarding', async (c) => {
  assertCsrf(c, c.env);
  const user = await requireUser(c.env, c);
  const { role, locale } = onboardingSchema.parse(await readJson(c));
  await c.env.DB.prepare('UPDATE users SET role = ?, locale = ?, onboarded_at = ? WHERE id = ?')
    .bind(role, locale, nowIso(), user.id)
    .run();
  const fresh = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
  await recordAudit(c.env, { userId: user.id, event: 'user.onboarded', meta: { role, locale }, ip: ipOf(c) });
  return c.json({ user: publicUser(fresh) });
});

authRoutes.post('/password', async (c) => {
  assertCsrf(c, c.env);
  const user = await requireUser(c.env, c);
  const limited = rateLimit(c.env, `password:${user.id}`, 6, 15 * 60_000);
  if (limited) throw new HttpError(429, 'RATE_LIMITED', `Try again in ${limited}s.`);
  const { currentPassword, newPassword } = passwordChangeSchema.parse(await readJson(c));
  await verifyCredentials(c.env, user.email, currentPassword);
  const hash = await hashPassword(newPassword);
  await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(hash, user.id).run();
  await c.env.DB.prepare(
    'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND jti != ?',
  )
    .bind(nowIso(), user.id, user.jti)
    .run();
  await recordAudit(c.env, { userId: user.id, event: 'auth.password_changed', ip: ipOf(c) });
  return c.json({ ok: true });
});

authRoutes.get('/sessions', async (c) => {
  const user = await requireUser(c.env, c);
  const rows = await c.env.DB.prepare(
    'SELECT jti, created_at, expires_at, ip, user_agent FROM sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC',
  )
    .bind(user.id)
    .all();
  return c.json({
    sessions: (rows.results ?? []).map((s) => ({
      current: s.jti === user.jti,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      device: s.user_agent ? s.user_agent.slice(0, 80) : 'Unknown device',
    })),
  });
});

authRoutes.delete('/sessions', async (c) => {
  assertCsrf(c, c.env);
  const user = await requireUser(c.env, c);
  await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND jti != ?')
    .bind(nowIso(), user.id, user.jti)
    .run();
  await recordAudit(c.env, { userId: user.id, event: 'auth.sessions_revoked', ip: ipOf(c) });
  return c.json({ ok: true });
});
