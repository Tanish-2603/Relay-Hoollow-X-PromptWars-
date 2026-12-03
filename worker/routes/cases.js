import { Hono } from 'hono';
import { HttpError, assertCsrf, rateLimit, requireUser } from '../auth.js';
import { one, run, nowIso, recordAudit, uid } from '../db.js';
import { getCaseForUser, listCases, runPipeline } from '../analysis.js';
import { buildPacket } from '../../shared/packet.js';
import { ipOf, parsePositive, readJson } from './helpers.js';
import { analyzeSchema } from '../../shared/schemas.js';
import {
  ACTION_VERBS, FALLBACK_HOLD_MEDICATION, TransitionError, approvalExtras, nextActionStatus, parsePayload, shareExpiry,
} from '../../shared/actionTransitions.js';

export const caseRoutes = new Hono();

caseRoutes.post('/', async (c) => {
  const user = await requireUser(c.env, c);
  assertCsrf(c, c.env);
  const limited = rateLimit(c.env, `analyze:${user.id}`, 20, 60_000);
  if (limited) throw new HttpError(429, 'RATE_LIMITED', `Slow down a moment — 20 analyses per minute (${limited}s).`);
  const input = analyzeSchema.parse(await readJson(c));
  const item = await runPipeline(c.env, { userId: user.id, input, ip: ipOf(c) });
  return c.json({ case: item }, 201);
});

caseRoutes.get('/', async (c) => {
  const user = await requireUser(c.env, c);
  const limit = parsePositive(c.req.query('limit'), 20, 50);
  const offset = Math.max(0, Number(c.req.query('offset')) || 0);
  c.header('Cache-Control', 'no-store');
  return c.json(await listCases(c.env, user.id, { limit, offset }));
});

caseRoutes.get('/:id/packet', async (c) => {
  const user = await requireUser(c.env, c);
  const item = await getCaseForUser(c.env, c.req.param('id'), user.id);
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'Case not found.');
  const packet = buildPacket(item, { includeRaw: true });
  await recordAudit(c.env, { userId: user.id, caseId: item.id, event: 'case.packet_downloaded', ip: ipOf(c) });
  return new Response(packet, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="relay-handoff-${item.id.slice(0, 8)}.txt"`,
      'Cache-Control': 'no-store',
    },
  });
});

caseRoutes.get('/:id', async (c) => {
  const user = await requireUser(c.env, c);
  const item = await getCaseForUser(c.env, c.req.param('id'), user.id);
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'Case not found.');
  c.header('Cache-Control', 'no-store');
  return c.json({ case: item });
});

caseRoutes.delete('/:id', async (c) => {
  const user = await requireUser(c.env, c);
  assertCsrf(c, c.env);
  const row = await one(c.env.DB, 'SELECT id FROM cases WHERE id = ? AND user_id = ?', c.req.param('id'), user.id);
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Case not found.');
  await run(c.env.DB, 'DELETE FROM cases WHERE id = ? AND user_id = ?', row.id, user.id);
  await recordAudit(c.env, { userId: user.id, caseId: row.id, event: 'case.deleted', ip: ipOf(c) });
  return c.json({ ok: true });
});

function randomShareToken() {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function ensureShare(env, caseId) {
  const existing = await one(
    env.DB,
    `SELECT token, expires_at FROM shares
     WHERE case_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1`,
    caseId,
    nowIso(),
  );
  if (existing) return existing;
  const token = randomShareToken();
  const expiresAt = shareExpiry();
  await run(
    env.DB,
    'INSERT INTO shares (token, case_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    token,
    caseId,
    nowIso(),
    expiresAt,
  );
  return { token, expires_at: expiresAt };
}

/** Records a "Do not take" row once per medicine when the user approves a hold. */
async function recordMedicationGuard(env, caseId, medication) {
  const exists = await one(
    env.DB,
    "SELECT id FROM extractions WHERE case_id = ? AND kind = 'guard' AND value = ?",
    caseId,
    medication,
  );
  if (exists) return;
  const next = await one(
    env.DB,
    'SELECT COALESCE(MAX(position), -1) + 1 AS position FROM extractions WHERE case_id = ?',
    caseId,
  );
  await run(
    env.DB,
    `INSERT INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
     VALUES (?, ?, 'guard', 'Do not take', ?, 1, NULL, 1, 'Added by you from a safety finding.', ?)`,
    uid(),
    caseId,
    medication,
    next?.position ?? 0,
  );
}

caseRoutes.post('/:id/actions/:actionId/:verb', async (c) => {
  const user = await requireUser(c.env, c);
  assertCsrf(c, c.env);
  const verb = c.req.param('verb');
  // Reject a malformed request before touching the database.
  if (!ACTION_VERBS.includes(verb)) throw new HttpError(400, 'BAD_VERB', 'Unknown action transition.');

  const action = await one(
    c.env.DB,
    `SELECT a.* FROM actions a JOIN cases c ON c.id = a.case_id
     WHERE a.id = ? AND a.case_id = ? AND c.user_id = ?`,
    c.req.param('actionId'),
    c.req.param('id'),
    user.id,
  );
  if (!action) throw new HttpError(404, 'NOT_FOUND', 'Action not found.');

  let status;
  try {
    status = nextActionStatus(action.status, verb);
  } catch (err) {
    if (err instanceof TransitionError) throw new HttpError(err.status, err.code, err.message);
    throw err;
  }

  let link = action.link;
  let extra = null;

  if (verb === 'approve') {
    if (['handoff', 'share'].includes(action.kind)) {
      const share = await ensureShare(c.env, action.case_id);
      link = `/share/${share.token}`;
      extra = { expiresAt: share.expires_at };
    } else if (action.kind === 'hold_medication') {
      const medication = parsePayload(action.payload).medication || FALLBACK_HOLD_MEDICATION;
      await recordMedicationGuard(c.env, action.case_id, medication);
      extra = { medication };
    } else {
      const created = await one(c.env.DB, 'SELECT created_at FROM cases WHERE id = ?', action.case_id);
      extra = approvalExtras(action, { createdAt: created?.created_at });
    }
  }

  await run(
    c.env.DB,
    'UPDATE actions SET status = ?, link = ?, resolved_at = ? WHERE id = ?',
    status,
    link,
    nowIso(),
    action.id,
  );
  await run(c.env.DB, 'UPDATE cases SET updated_at = ? WHERE id = ?', nowIso(), action.case_id);
  await recordAudit(c.env, {
    userId: user.id,
    caseId: action.case_id,
    event: `action.${verb}`,
    meta: { kind: action.kind, actionId: action.id },
    ip: ipOf(c),
  });

  return c.json({ case: await getCaseForUser(c.env, action.case_id, user.id), extra });
});

caseRoutes.post('/:id/share', async (c) => {
  const user = await requireUser(c.env, c);
  assertCsrf(c, c.env);
  const item = await getCaseForUser(c.env, c.req.param('id'), user.id);
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'Case not found.');
  const share = await ensureShare(c.env, item.id);
  await run(c.env.DB, 'UPDATE cases SET updated_at = ? WHERE id = ?', nowIso(), item.id);
  await recordAudit(c.env, { userId: user.id, caseId: item.id, event: 'case.shared', ip: ipOf(c) });
  return c.json({ token: share.token, expiresAt: share.expires_at, path: `/share/${share.token}` }, 201);
});

caseRoutes.delete('/:id/share', async (c) => {
  const user = await requireUser(c.env, c);
  assertCsrf(c, c.env);
  const item = await getCaseForUser(c.env, c.req.param('id'), user.id);
  if (!item) throw new HttpError(404, 'NOT_FOUND', 'Case not found.');
  await run(c.env.DB, 'UPDATE shares SET revoked_at = ? WHERE case_id = ? AND revoked_at IS NULL', nowIso(), item.id);
  await recordAudit(c.env, { userId: user.id, caseId: item.id, event: 'case.share_revoked', ip: ipOf(c) });
  return c.json({ ok: true });
});

