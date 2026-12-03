import express from 'express';
import { db } from '../db.js';
import { authenticate, requireRole } from '../auth.js';
import { recentSecurityEvents, rateLimitSnapshot } from '../rateLimit.js';
import { aiMode } from '../config.js';

export const adminRouter = express.Router();
adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get('/', (req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.email, u.name, u.role, u.locale, u.created_at, u.last_login_at,
      (SELECT COUNT(*) FROM cases c WHERE c.user_id = u.id) AS cases,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > datetime('now')) AS active_sessions
    FROM users u ORDER BY u.created_at
  `).all();

  const audit = db.prepare(`
    SELECT a.id, a.event, a.meta, a.ip, a.created_at, u.email
    FROM audit a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC LIMIT 40
  `).all().map((r) => ({ ...r, meta: r.meta ? JSON.parse(r.meta) : null }));

  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM cases) AS cases,
      (SELECT COUNT(*) FROM cases WHERE risk_level = 'emergency') AS emergencies,
      (SELECT COUNT(*) FROM cases WHERE escalated = 1) AS escalated,
      (SELECT COUNT(*) FROM findings WHERE severity IN ('critical','high')) AS catches,
      (SELECT COUNT(*) FROM actions WHERE status = 'completed') AS actionsDone,
      (SELECT COUNT(*) FROM shares WHERE revoked_at IS NULL AND expires_at > ?) AS activeShares
  `).get(new Date().toISOString());

  const injections = db.prepare(`
    SELECT c.id, c.title, c.created_at, u.email
    FROM cases c JOIN users u ON u.id = c.user_id
    WHERE c.injection_flags IS NOT NULL AND c.injection_flags != '[]'
    ORDER BY c.created_at DESC LIMIT 10
  `).all();

  res.set('Cache-Control', 'no-store');
  res.json({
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
    audit,
    totals,
    injections,
    security: { events: recentSecurityEvents(12), rateLimits: rateLimitSnapshot() },
    engine: { mode: aiMode() },
    uptimeSeconds: Math.round(process.uptime()),
  });
});
