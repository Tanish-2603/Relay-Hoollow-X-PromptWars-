import { getCookie, setCookie, deleteCookie } from 'hono/cookie';

const encoder = new TextEncoder();
const SESSION_COOKIE = 'relay_session';
const CSRF_COOKIE = 'relay_csrf';
const TTL_MINUTES = 120;

export class HttpError extends Error {
  constructor(status, code, message, fields = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const toB64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromB64url = (value) =>
  Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Cloudflare's Web Crypto rejects PBKDF2 iteration counts above 100,000.
const PBKDF2_ITERATIONS = 100_000;

/** PBKDF2-SHA256 via Web Crypto: available in Workers, no native dependency. */
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toB64url(salt)}$${toB64url(bits)}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('pbkdf2$')) return false;
  const [, iterations, salt, expected] = stored.split('$');
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromB64url(salt), iterations: Number(iterations), hash: 'SHA-256' },
    key,
    256,
  );
  return constantTimeEqual(toB64url(bits), expected);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function signJwt(payload, secret) {
  const header = toB64url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = toB64url(encoder.encode(JSON.stringify(payload)));
  const data = `${header}.${body}`;
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(data));
  return `${data}.${toB64url(signature)}`;
}

export async function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('malformed');
  const [header, body, signature] = parts;
  const valid = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    fromB64url(signature),
    encoder.encode(`${header}.${body}`),
  );
  if (!valid) throw new Error('signature');
  const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
  if (payload.exp * 1000 <= Date.now()) throw new Error('expired');
  if (payload.iss !== 'relay' || payload.aud !== 'relay-app') throw new Error('claims');
  return payload;
}

function jwtSecret(env) {
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < 24) {
    throw new HttpError(503, 'NOT_CONFIGURED', 'This deployment has no signing secret configured yet.');
  }
  return secret;
}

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

export function issueCsrf() {
  return toB64url(crypto.getRandomValues(new Uint8Array(24)));
}

export function setCsrfCookie(c, token) {
  setCookie(c, CSRF_COOKIE, token, {
    httpOnly: false,
    sameSite: 'Lax',
    secure: true,
    path: '/',
    maxAge: TTL_MINUTES * 60,
  });
}

export function clearAuthCookies(c) {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  deleteCookie(c, CSRF_COOKIE, { path: '/' });
}

export async function createSession(env, c, user) {
  const jti = uidLike();
  const expiresAt = new Date(Date.now() + TTL_MINUTES * 60_000).toISOString();
  await env.DB.prepare(
    'INSERT INTO sessions (jti, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(
      jti,
      user.id,
      new Date().toISOString(),
      expiresAt,
      c.req.header('cf-connecting-ip') || null,
      String(c.req.header('user-agent') || '').slice(0, 250),
    )
    .run();

  const token = await signJwt(
    {
      sub: user.id,
      jti,
      role: user.role,
      iss: 'relay',
      aud: 'relay-app',
      exp: Math.floor(Date.now() / 1000) + TTL_MINUTES * 60,
    },
    jwtSecret(env),
  );

  const csrf = issueCsrf();
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: true,
    path: '/',
    maxAge: TTL_MINUTES * 60,
  });
  setCsrfCookie(c, csrf);
  return { csrf, expiresAt };
}

function uidLike() {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function currentUser(env, c) {
  const raw = getCookie(c, SESSION_COOKIE);
  if (!raw) return null;
  let payload;
  try {
    payload = await verifyJwt(raw, jwtSecret(env));
  } catch {
    return null;
  }
  const session = await env.DB.prepare('SELECT * FROM sessions WHERE jti = ? AND user_id = ?')
    .bind(payload.jti, payload.sub)
    .first();
  if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) return null;
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(payload.sub).first();
  return user ? { ...user, jti: payload.jti } : null;
}

export async function requireUser(env, c) {
  const user = await currentUser(env, c);
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  return user;
}

/** Origin check + double-submit token. Required on every mutation. */
export function assertCsrf(c, env) {
  const origin = c.req.header('origin');
  if (origin) {
    let ok = false;
    try {
      ok = new URL(origin).host === c.req.header('host');
    } catch {
      ok = false;
    }
    const allow = String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!ok && !allow.includes(origin)) {
      throw new HttpError(403, 'BAD_ORIGIN', 'Request origin is not allowed.');
    }
  }
  const cookieToken = getCookie(c, CSRF_COOKIE);
  const headerToken = c.req.header('x-csrf-token');
  if (!cookieToken || !headerToken || !constantTimeEqual(cookieToken, headerToken)) {
    throw new HttpError(403, 'CSRF', 'Security token missing or stale. Reload the page.');
  }
}

export function requireRole(user, ...roles) {
  if (!roles.includes(user.role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this area.');
  }
}

export async function registerUser(env, { name, email, role, locale, passwordHash }, ip) {
  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) throw new HttpError(409, 'EMAIL_TAKEN', 'An account with that email already exists.');
  const id = uidLike();
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO users (id, email, name, password_hash, role, locale, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, email, name, passwordHash, role, locale, now)
    .run();
  await env.DB.prepare(
    "INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, NULL, 'auth.signup', ?, ?, ?)",
  )
    .bind(id, JSON.stringify({ role }), ip, now)
    .run();
  return env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
}

export async function verifyCredentials(env, email, password) {
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (user?.locked_until && new Date(user.locked_until) > new Date()) {
    throw new HttpError(429, 'LOCKED', 'Too many failed attempts. Try again in a few minutes.');
  }
  // Always hash something so the timing does not reveal whether the account exists.
  const stored = user?.password_hash ?? `pbkdf2$${PBKDF2_ITERATIONS}$${toB64url(new Uint8Array(16))}$${toB64url(new Uint8Array(32))}`;
  const ok = await verifyPassword(password, stored);
  if (!user || !ok) {
    if (user) {
      const failures = (user.failed_logins ?? 0) + 1;
      const lock = failures >= 8 ? new Date(Date.now() + 10 * 60_000).toISOString() : null;
      await env.DB.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?')
        .bind(failures, lock, user.id)
        .run();
    }
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  const now = new Date().toISOString();
  await env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?')
    .bind(now, user.id)
    .run();
  return { ...user, last_login_at: now };
}

export function rateLimit(env, key, max, windowMs) {
  const store = (globalThis.__relayRateBuckets ??= new Map());
  const now = Date.now();
  const bucket = store.get(key);
  if (!bucket || bucket.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  bucket.count += 1;
  if (bucket.count > max) {
    return Math.ceil((bucket.resetAt - now) / 1000);
  }
  return null;
}

export async function revokeSession(env, jti) {
  await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE jti = ?')
    .bind(new Date().toISOString(), jti)
    .run();
}
