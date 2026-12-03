import express from 'express';
import { db } from '../db.js';
import { authenticate } from '../auth.js';
import { aiMode, config } from '../config.js';
import { activitySince, engineModelName, shapeTotals } from '../../shared/analytics.js';

const modelName = () => engineModelName(aiMode(), { geminiModel: config.ai.geminiModel, model: config.ai.model });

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
  `).all(userId, activitySince());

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

  const claims = db.prepare(`
    SELECT SUM(e.verified) AS verified, COUNT(*) AS total
    FROM extractions e JOIN cases c ON c.id = e.case_id WHERE c.user_id = ?
  `).get(userId);

  res.set('Cache-Control', 'no-store');
  res.json({
    totals: shapeTotals({ totals, findings: { total: findingTotals.total, caught: findingTotals.caught }, claims, actionStats }),
    byDay,
    byRisk,
    byChannel,
    topRules,
    engine: { mode: aiMode(), model: modelName() },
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
    model: modelName(),
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
  });
});
