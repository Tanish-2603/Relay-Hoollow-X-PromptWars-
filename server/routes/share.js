import express from 'express';
import { db } from '../db.js';
import { rateLimit } from '../rateLimit.js';
import { getCaseForUser } from '../analysis.js';
import { buildPacket, buildQuestions } from '../../shared/packet.js';
import { HttpError, nowIso } from '../util.js';

export const shareRouter = express.Router();

/**
 * Public, read-only, expiring. Returns a deliberately reduced view: no account
 * identity, no other cases, no raw source note, no user id.
 */
shareRouter.get(
  '/:token',
  rateLimit({ name: 'share-read', max: 60, windowMs: 60_000 }),
  (req, res, next) => {
    const token = String(req.params.token || '');
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
      return next(new HttpError(404, 'NOT_FOUND', 'This link is not valid.'));
    }
    const share = db.prepare('SELECT * FROM shares WHERE token = ?').get(token);
    if (!share || share.revoked_at || new Date(share.expires_at) <= new Date()) {
      return next(new HttpError(410, 'SHARE_EXPIRED', 'This handoff link has expired or been revoked.'));
    }
    const row = db.prepare('SELECT user_id FROM cases WHERE id = ?').get(share.case_id);
    if (!row) return next(new HttpError(404, 'NOT_FOUND', 'This case no longer exists.'));
    const item = getCaseForUser(share.case_id, row.user_id);
    if (!item) return next(new HttpError(404, 'NOT_FOUND', 'This case no longer exists.'));

    db.prepare('INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (NULL, ?, ?, NULL, ?, ?)')
      .run(item.id, 'share.viewed', req.ip, nowIso());

    // Security notes (blocked instructions) stay in the owner's view; the
    // recipient of a handoff gets clinical content only.
    const safeFindings = item.findings.filter((f) => f.severity !== 'info');
    const safeItem = { ...item, findings: safeFindings };

    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    res.json({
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
  },
);
