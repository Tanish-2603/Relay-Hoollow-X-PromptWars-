import express from 'express';
import { z } from 'zod';
import { db, recordAudit } from '../db.js';
import { authenticate } from '../auth.js';
import { rateLimit } from '../rateLimit.js';
import { getCaseForUser, listCases, runPipeline } from '../analysis.js';
import { HttpError, asyncRoute, nowIso, token as randomToken } from '../util.js';
import { buildPacket } from '../packet.js';

export const casesRouter = express.Router();
casesRouter.use(authenticate);

const analyzeSchema = z.object({
  text: z.string().trim().min(20, 'Add at least a sentence or two — 20 characters minimum.').max(20_000, 'Keep the note under 20,000 characters.'),
  title: z.string().trim().max(90).optional(),
  channel: z.enum(['text', 'voice', 'photo']).default('text'),
  locale: z.string().trim().max(40).default('English'),
  image: z
    .object({
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      data: z.string().max(4_500_000),
    })
    .optional(),
});

/** Client-side OCR fallback: the base64 never gets written to disk or the DB. */
casesRouter.post(
  '/',
  rateLimit({ name: 'analyze', max: 20, windowMs: 60_000, key: (req) => req.user.id, message: 'Slow down a moment — 20 analyses per minute.' }),
  asyncRoute(async (req, res) => {
    const input = analyzeSchema.parse(req.body);
    const item = await runPipeline({
      userId: req.user.id,
      input: input,
      ip: req.ip,
    });
    if (!item) throw new HttpError(500, 'ANALYSIS_FAILED', 'The case could not be saved.');
    res.status(201).json({ case: item });
  }),
);

casesRouter.get('/', (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  res.set('Cache-Control', 'no-store');
  res.json(listCases(req.user.id, { limit, offset }));
});

casesRouter.get('/:id', (req, res, next) => {
  const item = getCaseForUser(req.params.id, req.user.id);
  if (!item) return next(new HttpError(404, 'NOT_FOUND', 'Case not found.'));
  res.set('Cache-Control', 'no-store');
  res.json({ case: item });
});

casesRouter.delete('/:id', (req, res, next) => {
  const row = db.prepare('SELECT id FROM cases WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return next(new HttpError(404, 'NOT_FOUND', 'Case not found.'));
  db.prepare('DELETE FROM cases WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  recordAudit({ userId: req.user.id, caseId: req.params.id, event: 'case.deleted', ip: req.ip });
  res.json({ ok: true });
});

casesRouter.get('/:id/packet', (req, res, next) => {
  const item = getCaseForUser(req.params.id, req.user.id);
  if (!item) return next(new HttpError(404, 'NOT_FOUND', 'Case not found.'));
  const packet = buildPacket(item, { includeRaw: true });
  recordAudit({ userId: req.user.id, caseId: item.id, event: 'case.packet_downloaded', ip: req.ip });
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="relay-handoff-${item.id.slice(0, 8)}.txt"`);
  res.send(packet);
});

function actionWithOwnership(caseId, actionId, userId) {
  return db
    .prepare(`
      SELECT a.* FROM actions a
      JOIN cases c ON c.id = a.case_id
      WHERE a.id = ? AND a.case_id = ? AND c.user_id = ?
    `)
    .get(actionId, caseId, userId);
}

function ensureShare(caseId) {
  const existing = db
    .prepare(`SELECT token, expires_at, revoked_at FROM shares WHERE case_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1`)
    .get(caseId, nowIso());
  if (existing) return existing;
  const shareToken = randomToken(24);
  const expiresAt = new Date(Date.now() + 72 * 3_600_000).toISOString();
  db.prepare('INSERT INTO shares (token, case_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(shareToken, caseId, nowIso(), expiresAt);
  return { token: shareToken, expires_at: expiresAt };
}

casesRouter.post('/:id/actions/:actionId/:verb', asyncRoute(async (req, res) => {
  const verb = req.params.verb;
  if (!['approve', 'decline', 'complete'].includes(verb)) {
    throw new HttpError(400, 'BAD_VERB', 'Unknown action transition.');
  }
  const action = actionWithOwnership(req.params.id, req.params.actionId, req.user.id);
  if (!action) throw new HttpError(404, 'NOT_FOUND', 'Action not found.');

  if (action.status === 'declined' && verb !== 'complete') {
    throw new HttpError(409, 'ALREADY_DECLINED', 'This action was already declined.');
  }
  if (action.status === 'completed') {
    throw new HttpError(409, 'ALREADY_DONE', 'This action is already complete.');
  }

  const payload = action.payload ? JSON.parse(action.payload) : {};
  let link = action.link;
  let extra = null;

  if (verb === 'approve') {
    if (['handoff', 'share'].includes(action.kind)) {
      const share = ensureShare(action.case_id);
      link = `/share/${share.token}`;
      extra = { expiresAt: share.expires_at };
    }
    if (action.kind === 'hold_medication') {
      const medication = payload.medication || 'the flagged medicine';
      const exists = db
        .prepare(`SELECT id FROM extractions WHERE case_id = ? AND kind = 'guard' AND value = ?`)
        .get(action.case_id, medication);
      if (!exists) {
        const { position } = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM extractions WHERE case_id = ?').get(action.case_id);
        db.prepare(`INSERT INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
          VALUES (?, ?, 'guard', 'Do not take', ?, 1, NULL, 1, 'Added by you from a safety finding.', ?)`)
          .run(randomToken(8), action.case_id, medication, position);
      }
      extra = { medication };
    }
    if (action.kind === 'appointment') {
      extra = {
        draft: `Hello — I'm writing about a case Relay reviewed on ${new Date(itemDate(action.case_id)).toLocaleDateString()}. ${action.detail} Please could we arrange a review?\n\nThe attached handoff has the medicines, allergies and the findings Relay flagged.`,
      };
    }
    if (action.kind === 'social_referral') {
      extra = {
        steps: [
          'Contact the local authority housing team and quote the notice date — keep a photo of the notice.',
          'Ask the GP surgery about an urgent inhaler supply and a prescription prepayment certificate.',
          'Ask about a social prescribing link worker; take the handoff link to that first conversation.',
        ],
      };
    }
    if (action.kind === 'reminder') {
      extra = {
        schedule: ['08:00 — morning medicines with food', '20:00 — evening medicines', 'Sunday — weekly pill organiser refill'],
      };
    }
  }

  const status = verb === 'approve' ? 'approved' : verb === 'decline' ? 'declined' : 'completed';
  db.prepare('UPDATE actions SET status = ?, link = ?, resolved_at = ? WHERE id = ?')
    .run(status, link, nowIso(), action.id);
  db.prepare('UPDATE cases SET updated_at = ? WHERE id = ?').run(nowIso(), action.case_id);
  recordAudit({
    userId: req.user.id,
    caseId: action.case_id,
    event: `action.${verb}`,
    meta: { kind: action.kind, actionId: action.id },
    ip: req.ip,
  });

  res.json({ case: getCaseForUser(action.case_id, req.user.id), extra });
}));

function itemDate(caseId) {
  return db.prepare('SELECT created_at FROM cases WHERE id = ?').get(caseId)?.created_at ?? new Date().toISOString();
}

casesRouter.post('/:id/share', (req, res, next) => {
  const item = getCaseForUser(req.params.id, req.user.id);
  if (!item) return next(new HttpError(404, 'NOT_FOUND', 'Case not found.'));
  const share = ensureShare(item.id);
  db.prepare('UPDATE cases SET updated_at = ? WHERE id = ?').run(nowIso(), item.id);
  recordAudit({ userId: req.user.id, caseId: item.id, event: 'case.shared', ip: req.ip });
  res.status(201).json({ token: share.token, expiresAt: share.expires_at, path: `/share/${share.token}` });
});

casesRouter.delete('/:id/share', (req, res, next) => {
  const item = getCaseForUser(req.params.id, req.user.id);
  if (!item) return next(new HttpError(404, 'NOT_FOUND', 'Case not found.'));
  db.prepare('UPDATE shares SET revoked_at = ? WHERE case_id = ? AND revoked_at IS NULL').run(nowIso(), item.id);
  recordAudit({ userId: req.user.id, caseId: item.id, event: 'case.share_revoked', ip: req.ip });
  res.json({ ok: true });
});
