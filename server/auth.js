import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db, recordAudit } from './db.js';
import { HttpError, uid, nowIso } from './util.js';

const COOKIE = 'relay_session';
const CSRF_COOKIE = 'relay_csrf';
const BCRYPT_ROUNDS = 11;

export const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);

/** A dummy hash keeps "unknown email" and "wrong password" roughly the same cost. */
const DUMMY_HASH = '$2a$11$CwTycUXWue0Thq9StjUM0uJ8.6/6kYkR8h7y6nJ0oQ0jT3Hq5s9lK';

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    locale: row.locale,
    onboarded: !!row.onboarded_at,
    createdAt: row.created_at,
  };
}

export function createSession(user, req) {
  const jti = uid();
  const expiresAt = new Date(Date.now() + config.sessionTtlMinutes * 60_000).toISOString();
  db.prepare(
    'INSERT INTO sessions (jti, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(
    jti,
    user.id,
    nowIso(),
    expiresAt,
    req.ip ?? null,
    String(req.get('user-agent') || '').slice(0, 250),
  );
  const token = jwt.sign({ sub: user.id, jti, role: user.role }, config.jwtSecret, {
    expiresIn: `${config.sessionTtlMinutes}m`,
    issuer: 'relay',
    audience: 'relay-app',
  });
  return { token, expiresAt, jti };
}

export function setAuthCookies(res, token, csrf) {
  const base = {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: config.sessionTtlMinutes * 60_000,
  };
  res.cookie(COOKIE, token, base);
  // Readable by the SPA so it can echo it in the X-CSRF-Token header.
  res.cookie(CSRF_COOKIE, csrf, { ...base, httpOnly: false });
}

export function clearAuthCookies(res) {
  res.clearCookie(COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}

export function issueCsrf() {
  return uid().replace(/-/g, '');
}

/** Verifies the JWT *and* the server-side session row (revocation + expiry). */
export function authenticate(req, _res, next) {
  const bearer = req.get('authorization');
  const raw = req.cookies?.[COOKIE] || (bearer?.startsWith('Bearer ') ? bearer.slice(7) : null);
  if (!raw) return next(new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.'));

  let payload;
  try {
    payload = jwt.verify(raw, config.jwtSecret, { issuer: 'relay', audience: 'relay-app' });
  } catch (err) {
    const expired = err?.name === 'TokenExpiredError';
    return next(
      new HttpError(401, expired ? 'SESSION_EXPIRED' : 'INVALID_SESSION',
        expired ? 'Your session expired. Please sign in again.' : 'Invalid session.'),
    );
  }

  const session = db
    .prepare('SELECT * FROM sessions WHERE jti = ? AND user_id = ?')
    .get(payload.jti, payload.sub);
  if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) {
    return next(new HttpError(401, 'SESSION_EXPIRED', 'Your session ended. Please sign in again.'));
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!user) return next(new HttpError(401, 'INVALID_SESSION', 'Account not found.'));

  req.user = user;
  req.sessionJti = payload.jti;
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.'));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, 'FORBIDDEN', 'You do not have access to this area.'));
    }
    next();
  };
}

/**
 * CSRF defence in depth for state-changing requests:
 *  - same-origin check (blocks cross-site form/fetch),
 *  - double-submit token (blocks naive cross-site requests even behind a proxy).
 */
export function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const origin = req.get('origin');
  if (origin) {
    const allowed = new Set(config.allowedOrigins);
    const host = req.get('host');
    const sameHost = (() => {
      try {
        return new URL(origin).host === host;
      } catch {
        return false;
      }
    })();
    if (!sameHost && !allowed.has(origin)) {
      return next(new HttpError(403, 'BAD_ORIGIN', 'Request origin is not allowed.'));
    }
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new HttpError(403, 'CSRF', 'Security token missing or stale. Reload the page.'));
  }
  next();
}

export async function registerUser({ name, email, password, role, locale }, req) {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) throw new HttpError(409, 'EMAIL_TAKEN', 'An account with that email already exists.');

  const id = uid();
  const now = nowIso();
  const hash = await hashPassword(password);
  db.prepare(`
    INSERT INTO users (id, email, name, password_hash, role, locale, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, email, name, hash, role, locale, now);

  recordAudit({ userId: id, event: 'auth.signup', meta: { role }, ip: req.ip });
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export async function verifyCredentials(email, password) {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) ?? null;
  if (user?.locked_until && new Date(user.locked_until) > new Date()) {
    throw new HttpError(429, 'LOCKED', 'Too many failed attempts. Try again in a few minutes.');
  }
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !ok) {
    if (user) {
      const failures = user.failed_logins + 1;
      const lock = failures >= 8 ? new Date(Date.now() + 10 * 60_000).toISOString() : null;
      db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?')
        .run(failures, lock, user.id);
    }
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?')
    .run(nowIso(), user.id);
  return user;
}

export function revokeSession(jti) {
  db.prepare('UPDATE sessions SET revoked_at = ? WHERE jti = ?').run(nowIso(), jti);
}

export function revokeAllSessions(userId, exceptJti = null) {
  db.prepare(
    'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND jti != ?',
  ).run(nowIso(), userId, exceptJti ?? '');
}

export { COOKIE };
