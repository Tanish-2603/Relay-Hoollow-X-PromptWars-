import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Minimal .env loader — avoids a runtime dependency, never logs values. */
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnv(path.join(ROOT, '.env'));

const isProd = process.env.NODE_ENV === 'production';

/**
 * A stable development signing secret is persisted outside version control so
 * sessions survive a restart. Production refuses to boot without one.
 */
function resolveJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (isProd) {
    console.error('[relay] FATAL: JWT_SECRET must be set in production.');
    process.exit(1);
  }
  const secretFile = path.join(ROOT, 'server', 'data', '.dev-secret');
  fs.mkdirSync(path.dirname(secretFile), { recursive: true });
  if (fs.existsSync(secretFile)) return fs.readFileSync(secretFile, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, secret, { mode: 0o600 });
  return secret;
}

/**
 * How many reverse-proxy hops to trust for `req.ip`. Defaults to none, which is
 * right for a directly exposed process. Behind one proxy (Render, Fly, nginx)
 * set TRUST_PROXY=1, otherwise every visitor shares the proxy's IP and therefore
 * one rate-limit bucket. Only a hop count or a named range is accepted: a bare
 * `true` would trust a client-supplied X-Forwarded-For and let anyone spoof
 * their IP.
 */
export function resolveTrustProxy(raw) {
  const value = String(raw ?? '').trim();
  if (!value || value === 'false' || value === 'true') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value; // e.g. "loopback" or a CIDR list
}

const explicitPort = Number(process.env.PORT);

export const config = {
  isProd,
  // Some hosts inject PORT=0; treat anything non-positive as "use our default".
  port: Number.isInteger(explicitPort) && explicitPort > 0 ? explicitPort : 8787,
  host: process.env.HOST || '127.0.0.1',
  trustProxy: resolveTrustProxy(process.env.TRUST_PROXY),
  dbPath: path.resolve(ROOT, process.env.DB_PATH || 'server/data/relay.sqlite'),
  jwtSecret: resolveJwtSecret(),
  sessionTtlMinutes: Number(process.env.SESSION_TTL_MINUTES || 120),
  cookieSecure: String(process.env.COOKIE_SECURE || 'false') === 'true',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  ai: {
    geminiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    baseUrl: process.env.AI_BASE_URL || '',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',
  },
};

export function aiMode() {
  if (config.ai.geminiKey) return 'gemini';
  if (config.ai.baseUrl && config.ai.apiKey && config.ai.model) return 'openai-compatible';
  return 'demo';
}
