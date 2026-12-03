import express from 'express';
import { db, recordAudit } from '../db.js';
import { authenticate } from '../auth.js';
import { rateLimit } from '../rateLimit.js';
import { getCaseForUser, listCases, runPipeline } from '../analysis.js';
import { HttpError, asyncRoute, nowIso, token as randomToken } from '../util.js';
import { buildPacket } from '../../shared/packet.js';
import { analyzeSchema } from '../../shared/schemas.js';
import {
  ACTION_VERBS, FALLBACK_HOLD_MEDICATION, TransitionError, approvalExtras, nextActionStatus, parsePayload, shareExpiry,
} from '../../shared/actionTransitions.js';

export const casesRouter = express.Router();
casesRouter.use(authenticate);

/** Client-side OCR fallback: the base64 never gets written to disk or the DB. */
casesRouter.post(
  '/',
  rateLimit({ name: 'analyze', max: 20, windowMs: 60_000, key: (req) => req.user.id, message: 'Slow down a moment — 20 analyses per minute.' }),
  asyncRoute(async (req, res) => {
    const input = analyzeSchema.parse(req.body);
    const item = await runPipeline({
      userId: req.user.id,
      input,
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
  const expiresAt = shareExpiry();
  db.prepare('INSERT INTO shares (token, case_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(shareToken, caseId, nowIso(), expiresAt);
  return { token: shareToken, expires_at: expiresAt };
}

/** Records a "Do not take" row once per medicine when the user approves a hold. */
function recordMedicationGuard(caseId, medication) {
  const exists = db
    .prepare(`SELECT id FROM extractions WHERE case_id = ? AND kind = 'guard' AND value = ?`)
    .get(caseId, medication);
  if (exists) return;
  const { position } = db
    .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM extractions WHERE case_id = ?')
    .get(caseId);
  db.prepare(`INSERT INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
    VALUES (?, ?, 'guard', 'Do not take', ?, 1, NULL, 1, 'Added by you from a safety finding.', ?)`)
    .run(randomToken(8), caseId, medication, position);
}

casesRouter.post('/:id/actions/:actionId/:verb', asyncRoute(async (req, res) => {
  // Reject a malformed request before touching the database.
  if (!ACTION_VERBS.includes(req.params.verb)) {
    throw new HttpError(400, 'BAD_VERB', 'Unknown action transition.');
  }
  const action = actionWithOwnership(req.params.id, req.params.actionId, req.user.id);
  if (!action) throw new HttpError(404, 'NOT_FOUND', 'Action not found.');

  let status;
  try {
    status = nextActionStatus(action.status, req.params.verb);
  } catch (err) {
    if (err instanceof TransitionError) throw new HttpError(err.status, err.code, err.message);
    throw err;
  }
  const verb = req.params.verb;

  let link = action.link;
  let extra = null;

  if (verb === 'approve') {
    if (['handoff', 'share'].includes(action.kind)) {
      const share = ensureShare(action.case_id);
      link = `/share/${share.token}`;
      extra = { expiresAt: share.expires_at };
    } else if (action.kind === 'hold_medication') {
      const medication = parsePayload(action.payload).medication || FALLBACK_HOLD_MEDICATION;
      recordMedicationGuard(action.case_id, medication);
      extra = { medication };
    } else {
      const created = db.prepare('SELECT created_at FROM cases WHERE id = ?').get(action.case_id);
      extra = approvalExtras(action, { createdAt: created?.created_at });
    }
  }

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
