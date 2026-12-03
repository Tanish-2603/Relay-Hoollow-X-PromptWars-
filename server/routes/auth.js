import express from 'express';
import { z } from 'zod';
import { db, recordAudit } from '../db.js';
import {
  authenticate, clearAuthCookies, createSession, csrfGuard, hashPassword, issueCsrf,
  publicUser, registerUser, revokeAllSessions, revokeSession, setAuthCookies, verifyCredentials,
  COOKIE,
} from '../auth.js';
import { rateLimit } from '../rateLimit.js';
import { config } from '../config.js';
import { HttpError, asyncRoute, nowIso } from '../util.js';

export const authRouter = express.Router();

const ROLES = ['patient', 'caregiver', 'clinician'];
const password = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(200, 'Password is too long.')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Include at least one letter and one number.');

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Tell us your name.').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
  password,
  role: z.enum(ROLES).default('patient'),
  locale: z.string().trim().max(40).default('English'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
  password: z.string().min(1, 'Enter your password.').max(200),
});

/** Issues the CSRF cookie + returns the current session, or null. */
authRouter.get('/session', (req, res) => {
  const csrf = issueCsrf();
  res.cookie('relay_csrf', csrf, {
    httpOnly: false,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: config.sessionTtlMinutes * 60_000,
  });

  const raw = req.cookies?.[COOKIE];
  if (!raw) return res.json({ user: null, csrf });
  // Reuse the shared middleware so expiration and revocation are enforced here too.
  authenticate(req, res, (err) => {
    if (err) {
      clearAuthCookies(res);
      return res.json({ user: null, csrf, reason: err.code ?? 'INVALID_SESSION' });
    }
    res.set('Cache-Control', 'no-store');
    res.json({ user: publicUser(req.user), csrf });
  });
});

authRouter.post(
  '/signup',
  csrfGuard,
  rateLimit({ name: 'signup', max: 8, windowMs: 60 * 60_000, message: 'Too many accounts from this address. Try again later.' }),
  asyncRoute(async (req, res) => {
    const data = signupSchema.parse(req.body);
    const user = await registerUser(data, req);
    const { token } = createSession(user, req);
    setAuthCookies(res, token, issueCsrf());
    res.status(201).json({ user: publicUser(user) });
  }),
);

authRouter.post(
  '/login',
  csrfGuard,
  rateLimit({
    name: 'login',
    max: 8,
    windowMs: 10 * 60_000,
    key: (req) => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
    message: 'Too many sign-in attempts. Wait a few minutes and try again.',
  }),
  asyncRoute(async (req, res) => {
    const { email, password: plain } = loginSchema.parse(req.body);
    const user = await verifyCredentials(email, plain);
    const { token } = createSession(user, req);
    setAuthCookies(res, token, issueCsrf());
    recordAudit({ userId: user.id, event: 'auth.login', ip: req.ip });
    res.json({ user: publicUser(user) });
  }),
);

authRouter.post('/logout', authenticate, csrfGuard, (req, res) => {
  revokeSession(req.sessionJti);
  recordAudit({ userId: req.user.id, event: 'auth.logout', ip: req.ip });
  clearAuthCookies(res);
  res.json({ ok: true });
});

authRouter.post(
  '/onboarding',
  authenticate,
  csrfGuard,
  asyncRoute(async (req, res) => {
    const schema = z.object({
      role: z.enum(ROLES),
      locale: z.string().trim().min(2).max(40),
    });
    const { role, locale } = schema.parse(req.body);
    db.prepare('UPDATE users SET role = ?, locale = ?, onboarded_at = ? WHERE id = ?')
      .run(role, locale, nowIso(), req.user.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    recordAudit({ userId: user.id, event: 'user.onboarded', meta: { role, locale }, ip: req.ip });
    res.json({ user: publicUser(user) });
  }),
);

authRouter.post(
  '/password',
  authenticate,
  csrfGuard,
  rateLimit({ name: 'password', max: 6, windowMs: 15 * 60_000 }),
  asyncRoute(async (req, res) => {
    const schema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: password });
    const { currentPassword, newPassword } = schema.parse(req.body);
    await verifyCredentials(req.user.email, currentPassword);
    const hash = await hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
    revokeAllSessions(req.user.id, req.sessionJti);
    recordAudit({ userId: req.user.id, event: 'auth.password_changed', ip: req.ip });
    res.json({ ok: true });
  }),
);

authRouter.get('/sessions', authenticate, (req, res) => {
  const rows = db
    .prepare('SELECT jti, created_at, expires_at, ip, user_agent FROM sessions WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC')
    .all(req.user.id);
  res.json({
    sessions: rows.map((s) => ({
      current: s.jti === req.sessionJti,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      device: s.user_agent ? s.user_agent.slice(0, 80) : 'Unknown device',
    })),
  });
});

authRouter.delete('/sessions', authenticate, csrfGuard, (req, res) => {
  revokeAllSessions(req.user.id, req.sessionJti);
  recordAudit({ userId: req.user.id, event: 'auth.sessions_revoked', ip: req.ip });
  res.json({ ok: true });
});

authRouter.get('/me', authenticate, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ user: publicUser(req.user) });
});

export { HttpError };
