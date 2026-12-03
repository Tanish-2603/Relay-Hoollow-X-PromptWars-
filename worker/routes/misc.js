import { Hono } from 'hono';
import { HttpError, currentUser, rateLimit, requireUser, requireRole } from '../auth.js';
import { all, one } from '../db.js';
import { getCaseForUser } from '../analysis.js';
import { buildPacket, buildQuestions } from '../../server/packet.js';
import { aiMode } from '../ai.js';
import { ipOf } from './helpers.js';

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

  const since = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10);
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

  const actions = Object.fromEntries(actionStats.map((r) => [r.status, r.count]));
  const mode = aiMode(c.env);
  c.header('Cache-Control', 'no-store');
  return c.json({
    totals: {
      cases: totals?.cases ?? 0,
      emergencies: totals?.emergencies ?? 0,
      urgent: totals?.urgent ?? 0,
      escalated: totals?.escalated ?? 0,
      needsReview: totals?.needsReview ?? 0,
      avgConfidence: totals?.avgConfidence ?? 0,
      avgLatency: Math.round(totals?.avgLatency ?? 0),
      findings: findings?.total ?? 0,
      safetyCatches: findings?.caught ?? 0,
      actionsCompleted: actions.completed ?? 0,
      actionsPending: actions.proposed ?? 0,
      verifiedRate: claims?.total ? (claims.verified ?? 0) / claims.total : 0,
      minutesSaved: (totals?.cases ?? 0) * 18,
    },
    byDay,
    byRisk,
    byChannel,
    topRules,
    engine: {
      mode,
      model: mode === 'gemini' ? c.env.GEMINI_MODEL || 'gemini-2.5-flash' : mode === 'openai-compatible' ? c.env.AI_MODEL : 'relay-extractor-v2',
    },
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
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
    throw new HttpError(404, 'NOT_FOUND', 'This link is not valid.');
  }
  const limited = rateLimit(c.env, `share:${ipOf(c)}`, 60, 60_000);
  if (limited) throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.');

  const share = await one(c.env.DB, 'SELECT * FROM shares WHERE token = ?', token);
  if (!share || share.revoked_at || new Date(share.expires_at) <= new Date()) {
    throw new HttpError(410, 'SHARE_EXPIRED', 'This handoff link has expired or been revoked.');
  }
  const owner = await one(c.env.DB, 'SELECT user_id FROM cases WHERE id = ?', share.case_id);
  if (!owner) throw new HttpError(404, 'NOT_FOUND', 'This case no longer exists.');
  const item = await getCaseForUser(c.env, share.case_id, owner.user_id);
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'This case no longer exists.');

  await c.env.DB.prepare(
    "INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (NULL, ?, 'share.viewed', NULL, ?, ?)",
  )
    .bind(item.id, ipOf(c), new Date().toISOString())
    .run();

  const safeFindings = item.findings.filter((f) => f.severity !== 'info');
  const safeItem = { ...item, findings: safeFindings };
  c.header('Cache-Control', 'no-store');
  c.header('Referrer-Policy', 'no-referrer');
  return c.json({
    share: {
      expiresAt: share.expires_at,
      case: {
        title: item.title,
        createdAt: item.createdAt,
        riskLevel: item.riskLevel,
        escalated: item.escalated,
        decisionReason: item.decisionReason,
        summary: item.summary,
        confidence: item.confidence,
        engine: item.engine,
        model: item.model,
        findings: safeFindings,
        extractions: item.extractions,
        questions: buildQuestions(safeItem),
        packet: buildPacket(safeItem, { includeRaw: false }),
      },
    },
  });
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
    model: aiMode(c.env) === 'gemini' ? c.env.GEMINI_MODEL || 'gemini-2.5-flash' : aiMode(c.env) === 'openai-compatible' ? c.env.AI_MODEL : 'relay-extractor-v2',
    runtime: 'cloudflare-worker',
  });
}

export async function whoami(c) {
  const user = await currentUser(c.env, c);
  return c.json({ user });
}
