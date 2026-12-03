import { db, recordAudit } from './db.js';
import { HttpError } from './util.js';

/**
 * In-memory fixed-window limiter. Enough for a single-process prototype and
 * deliberately boring: no external store, no silent bypass.
 */
const buckets = new Map();

export function rateLimit({ name, max, windowMs, key = (req) => req.ip, message }) {
  return (req, res, next) => {
    const scopeKey = `${name}:${key(req) ?? 'unknown'}`;
    const now = Date.now();
    const bucket = buckets.get(scopeKey);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(scopeKey, { count: 1, resetAt: now + windowMs });
      return next();
    }

    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      recordAudit({
        userId: req.user?.id ?? null,
        event: 'security.rate_limited',
        meta: { scope: name, retryAfter },
        ip: req.ip,
      });
      return next(
        new HttpError(
          429,
          'RATE_LIMITED',
          message || `Too many requests. Try again in ${retryAfter}s.`,
        ),
      );
    }
    next();
  };
}

export function rateLimitSnapshot() {
  const now = Date.now();
  let active = 0;
  for (const bucket of buckets.values()) if (bucket.resetAt > now) active += 1;
  return { activeBuckets: active, trackedScopes: buckets.size };
}

/** Periodic cleanup so the map cannot grow unbounded. */
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}, 5 * 60_000).unref();

export function recentSecurityEvents(limit = 20) {
  return db
    .prepare(
      `SELECT event, meta, ip, created_at FROM audit
       WHERE event LIKE 'security.%' OR event LIKE 'case.injection%'
       ORDER BY id DESC LIMIT ?`,
    )
    .all(limit);
}
