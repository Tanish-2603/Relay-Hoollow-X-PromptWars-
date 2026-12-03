import express from 'express';
import { db } from '../db.js';
import { authenticate } from '../auth.js';
import { aiMode, config } from '../config.js';

export const analyticsRouter = express.Router();
analyticsRouter.use(authenticate);

analyticsRouter.get('/', (req, res) => {
  const userId = req.user.id;

  const totals = db.prepare(`
    SELECT
      COUNT(*) AS cases,
      SUM(CASE WHEN risk_level = 'emergency' THEN 1 ELSE 0 END) AS emergencies,
      SUM(CASE WHEN risk_level = 'urgent' THEN 1 ELSE 0 END) AS urgent,
      SUM(CASE WHEN escalated = 1 THEN 1 ELSE 0 END) AS escalated,
      SUM(CASE WHEN needs_review = 1 THEN 1 ELSE 0 END) AS needsReview,
      AVG(confidence) AS avgConfidence,
      AVG(latency_ms) AS avgLatency
    FROM cases WHERE user_id = ?
  `).get(userId);

  const findingTotals = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN f.severity IN ('critical','high') THEN 1 ELSE 0 END) AS caught,
      COUNT(DISTINCT c.id) AS casesWithFindings
    FROM findings f JOIN cases c ON c.id = f.case_id
    WHERE c.user_id = ?
  `).get(userId);

  const byDay = db.prepare(`
    SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count,
      SUM(CASE WHEN risk_level = 'emergency' THEN 1 ELSE 0 END) AS emergencies
    FROM cases WHERE user_id = ? AND created_at >= ?
    GROUP BY day ORDER BY day
  `).all(userId, new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10));

  const byRisk = db.prepare(`
    SELECT risk_level AS risk, COUNT(*) AS count FROM cases WHERE user_id = ?
    GROUP BY risk_level
  `).all(userId);

  const byChannel = db.prepare(`
    SELECT channel, COUNT(*) AS count FROM cases WHERE user_id = ?
    GROUP BY channel
  `).all(userId);

  const actionStats = db.prepare(`
    SELECT a.status, COUNT(*) AS count FROM actions a
    JOIN cases c ON c.id = a.case_id WHERE c.user_id = ? GROUP BY a.status
  `).all(userId);

  const topRules = db.prepare(`
    SELECT f.rule_id AS ruleId, f.title, COUNT(*) AS count
    FROM findings f JOIN cases c ON c.id = f.case_id
    WHERE c.user_id = ? AND f.severity != 'info'
    GROUP BY f.rule_id ORDER BY count DESC LIMIT 5
  `).all(userId);

  const actions = Object.fromEntries(actionStats.map((r) => [r.status, r.count]));
  const verifiedClaims = db.prepare(`
    SELECT SUM(e.verified) AS verified, COUNT(*) AS total
    FROM extractions e JOIN cases c ON c.id = e.case_id WHERE c.user_id = ?
  `).get(userId);

  res.set('Cache-Control', 'no-store');
  res.json({
    totals: {
      cases: totals.cases ?? 0,
      emergencies: totals.emergencies ?? 0,
      urgent: totals.urgent ?? 0,
      escalated: totals.escalated ?? 0,
      needsReview: totals.needsReview ?? 0,
      avgConfidence: totals.avgConfidence ?? 0,
      avgLatency: Math.round(totals.avgLatency ?? 0),
      findings: findingTotals.total ?? 0,
      safetyCatches: findingTotals.caught ?? 0,
      actionsCompleted: actions.completed ?? 0,
      actionsPending: actions.proposed ?? 0,
      verifiedRate: verifiedClaims.total ? (verifiedClaims.verified ?? 0) / verifiedClaims.total : 0,
      // Estimate: 18 minutes of retelling history per handoff, shown as an estimate.
      minutesSaved: (totals.cases ?? 0) * 18,
    },
    byDay,
    byRisk,
    byChannel,
    topRules,
    engine: { mode: aiMode(), model: aiMode() === 'gemini' ? config.ai.geminiModel : aiMode() === 'openai-compatible' ? config.ai.model : 'relay-extractor-v2' },
  });
});

export const healthRouter = express.Router();

const startedAt = Date.now();
healthRouter.get('/', (_req, res) => {
  let dbOk = true;
  try {
    db.prepare('SELECT 1 AS ok').get();
  } catch {
    dbOk = false;
  }
  res.set('Cache-Control', 'no-store');
  res.json({
    ok: dbOk,
    db: dbOk ? 'connected' : 'unavailable',
    engine: aiMode(),
    model: aiMode() === 'gemini' ? config.ai.geminiModel : aiMode() === 'openai-compatible' ? config.ai.model : 'relay-extractor-v2',
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
  });
});
