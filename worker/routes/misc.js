import { Hono } from 'hono';
import { HttpError, rateLimit, requireUser, requireRole } from '../auth.js';
import { all, one } from '../db.js';
import { getCaseForUser } from '../analysis.js';
import { buildShareView, isShareActive, isValidShareToken } from '../../shared/shareView.js';
import { activitySince, engineModelName, shapeTotals } from '../../shared/analytics.js';
import { aiMode } from '../ai.js';
import { ipOf } from './helpers.js';

const modelName = (env) =>
  engineModelName(aiMode(env), { geminiModel: env.GEMINI_MODEL, model: env.AI_MODEL });

export const analyticsRoutes = new Hono();

analyticsRoutes.get('/', async (c) => {
  const user = await requireUser(c.env, c);
  const db = c.env.DB;

  const totals = await one(
    db,
    `SELECT COUNT(*) AS cases,
      SUM(CASE WHEN risk_level = 'emergency' THEN 1 ELSE 0 END) AS emergencies,
      SUM(CASE WHEN risk_level = 'urgent' THEN 1 ELSE 0 END) AS urgent,
      SUM(CASE WHEN escalated = 1 THEN 1 ELSE 0 END) AS escalated,
      SUM(CASE WHEN needs_review = 1 THEN 1 ELSE 0 END) AS needsReview,
      AVG(confidence) AS avgConfidence,
      AVG(latency_ms) AS avgLatency
     FROM cases WHERE user_id = ?`,
    user.id,
  );

  const findings = await one(
    db,
    `SELECT COUNT(*) AS total,
      SUM(CASE WHEN f.severity IN ('critical','high') THEN 1 ELSE 0 END) AS caught
     FROM findings f JOIN cases c ON c.id = f.case_id WHERE c.user_id = ?`,
    user.id,
  );

  const since = activitySince();
  const byDay = await all(
    db,
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count,
      SUM(CASE WHEN risk_level = 'emergency' THEN 1 ELSE 0 END) AS emergencies
     FROM cases WHERE user_id = ? AND created_at >= ? GROUP BY day ORDER BY day`,
    user.id,
    since,
  );
  const byRisk = await all(db, 'SELECT risk_level AS risk, COUNT(*) AS count FROM cases WHERE user_id = ? GROUP BY risk_level', user.id);
  const byChannel = await all(db, 'SELECT channel, COUNT(*) AS count FROM cases WHERE user_id = ? GROUP BY channel', user.id);
  const actionStats = await all(
    db,
    'SELECT a.status, COUNT(*) AS count FROM actions a JOIN cases c ON c.id = a.case_id WHERE c.user_id = ? GROUP BY a.status',
    user.id,
  );
  const topRules = await all(
    db,
    `SELECT f.rule_id AS ruleId, f.title, COUNT(*) AS count
     FROM findings f JOIN cases c ON c.id = f.case_id
     WHERE c.user_id = ? AND f.severity != 'info' GROUP BY f.rule_id ORDER BY count DESC LIMIT 5`,
    user.id,
  );
  const claims = await one(
    db,
    'SELECT SUM(e.verified) AS verified, COUNT(*) AS total FROM extractions e JOIN cases c ON c.id = e.case_id WHERE c.user_id = ?',
    user.id,
  );

  c.header('Cache-Control', 'no-store');
  return c.json({
    totals: shapeTotals({
      totals,
      findings: { total: findings?.total, caught: findings?.caught },
      claims,
      actionStats,
    }),
    byDay,
    byRisk,
    byChannel,
    topRules,
    engine: { mode: aiMode(c.env), model: modelName(c.env) },
  });
});

export const adminRoutes = new Hono();

adminRoutes.get('/', async (c) => {
  const user = await requireUser(c.env, c);
  requireRole(user, 'admin');
  const db = c.env.DB;
  const now = new Date().toISOString();

  const users = await all(
    db,
    `SELECT u.id, u.email, u.name, u.role, u.locale, u.created_at, u.last_login_at,
      (SELECT COUNT(*) FROM cases c WHERE c.user_id = u.id) AS cases,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > ?) AS active_sessions
     FROM users u ORDER BY u.created_at`,
    now,
  );

  const auditRows = await all(
    db,
    `SELECT a.id, a.event, a.meta, a.ip, a.created_at, u.email
     FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 40`,
  );

  const totals = await one(
    db,
    `SELECT
      (SELECT COUNT(*) FROM cases) AS cases,
      (SELECT COUNT(*) FROM cases WHERE risk_level = 'emergency') AS emergencies,
      (SELECT COUNT(*) FROM cases WHERE escalated = 1) AS escalated,
      (SELECT COUNT(*) FROM findings WHERE severity IN ('critical','high')) AS catches,
      (SELECT COUNT(*) FROM actions WHERE status = 'completed') AS actionsDone,
      (SELECT COUNT(*) FROM shares WHERE revoked_at IS NULL AND expires_at > ?) AS activeShares`,
    now,
  );

  const injections = await all(
    db,
    `SELECT c.id, c.title, c.created_at, u.email FROM cases c JOIN users u ON u.id = c.user_id
     WHERE c.injection_flags IS NOT NULL AND c.injection_flags != '[]'
     ORDER BY c.created_at DESC LIMIT 10`,
  );

  const security = await all(
    db,
    `SELECT event, meta, ip, created_at FROM audit
     WHERE event LIKE 'security.%' OR event LIKE 'case.injection%' ORDER BY id DESC LIMIT 12`,
  );

  c.header('Cache-Control', 'no-store');
  return c.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      locale: u.locale,
      createdAt: u.created_at,
      lastLoginAt: u.last_login_at,
      cases: u.cases,
      activeSessions: u.active_sessions,
    })),
    audit: auditRows.map((r) => ({ ...r, meta: r.meta ? JSON.parse(r.meta) : null })),
    totals,
    injections,
    security: {
      events: security.map((e) => ({ ...e, meta: e.meta ? JSON.parse(e.meta) : null })),
      rateLimits: { activeBuckets: globalThis.__relayRateBuckets?.size ?? 0, trackedScopes: globalThis.__relayRateBuckets?.size ?? 0 },
    },
    engine: { mode: aiMode(c.env) },
    uptimeSeconds: Math.round(performance.now() / 1000),
  });
});

export const shareRoutes = new Hono();

shareRoutes.get('/:token', async (c) => {
  const token = String(c.req.param('token') || '');
  if (!isValidShareToken(token)) {
    throw new HttpError(404, 'NOT_FOUND', 'This link is not valid.');
  }
  const limited = rateLimit(c.env, `share:${ipOf(c)}`, 60, 60_000);
  if (limited) throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.');

  const share = await one(c.env.DB, 'SELECT * FROM shares WHERE token = ?', token);
  if (!isShareActive(share)) {
    throw new HttpError(410, 'SHARE_EXPIRED', 'This handoff link has expired or been revoked.');
  }
  const owner = await one(c.env.DB, 'SELECT user_id FROM cases WHERE id = ?', share.case_id);
  const item = owner && (await getCaseForUser(c.env, share.case_id, owner.user_id));
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'This case no longer exists.');

  await c.env.DB.prepare(
    "INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (NULL, ?, 'share.viewed', NULL, ?, ?)",
  )
    .bind(item.id, ipOf(c), new Date().toISOString())
    .run();

  c.header('Cache-Control', 'no-store');
  c.header('Referrer-Policy', 'no-referrer');
  return c.json({ share: buildShareView(item, share) });
});

export async function health(c) {
  let dbOk = true;
  try {
    await one(c.env.DB, 'SELECT 1 AS ok');
  } catch {
    dbOk = false;
  }
  c.header('Cache-Control', 'no-store');
  return c.json({
    ok: dbOk,
    db: dbOk ? 'connected' : 'unavailable',
    engine: aiMode(c.env),
    model: modelName(c.env),
    runtime: 'cloudflare-worker',
  });
}
