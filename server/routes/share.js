import express from 'express';
import { db } from '../db.js';
import { rateLimit } from '../rateLimit.js';
import { getCaseForUser } from '../analysis.js';
import { buildShareView, isShareActive, isValidShareToken } from '../../shared/shareView.js';
import { HttpError, nowIso } from '../util.js';

export const shareRouter = express.Router();

/**
 * Public, read-only, expiring. The privacy boundary (what a recipient may see)
 * is defined once in `shared/shareView.js`, shared with the Worker.
 */
shareRouter.get(
  '/:token',
  rateLimit({ name: 'share-read', max: 60, windowMs: 60_000 }),
  (req, res, next) => {
    const token = String(req.params.token || '');
    if (!isValidShareToken(token)) {
      return next(new HttpError(404, 'NOT_FOUND', 'This link is not valid.'));
    }
    const share = db.prepare('SELECT * FROM shares WHERE token = ?').get(token);
    if (!isShareActive(share)) {
      return next(new HttpError(410, 'SHARE_EXPIRED', 'This handoff link has expired or been revoked.'));
    }
    const owner = db.prepare('SELECT user_id FROM cases WHERE id = ?').get(share.case_id);
    const item = owner && getCaseForUser(share.case_id, owner.user_id);
    if (!item) return next(new HttpError(404, 'NOT_FOUND', 'This case no longer exists.'));

    db.prepare('INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (NULL, ?, ?, NULL, ?, ?)')
      .run(item.id, 'share.viewed', req.ip, nowIso());

    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    res.json({ share: buildShareView(item, share) });
  },
);
