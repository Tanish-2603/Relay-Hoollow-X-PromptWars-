import { db } from './db.js';
import { uid, nowIso } from './util.js';
import { reason } from './reasoner.js';
import { detectInjection } from '../shared/safety/engine.js';
import { analysisAuditMeta, assembleCase } from '../shared/analysis.js';
import { mapAction, mapCase, mapCaseListItem, mapExtraction, mapFinding } from '../shared/mappers.js';

const CASE_SELECT = `
  SELECT id, title, channel, language, raw_input, status, engine, model, latency_ms, ai_intent,
         risk_level, decision_reason, escalated, summary, patient_json, confidence, needs_review,
         injection_flags, error, created_at, updated_at
  FROM cases
`;

/**
 * Full pipeline: sanitise → model/heuristic → schema validation → grounding →
 * deterministic safety → action plan. The decisions live in
 * `shared/analysis.js`; this file only persists the result to SQLite.
 *
 * The case row is created first so a crash leaves a visible failed case rather
 * than a silent one.
 */
export async function runPipeline({ userId, input, ip }) {
  const started = Date.now();
  const caseId = uid();
  const now = nowIso();
  const channel = ['text', 'voice', 'photo'].includes(input.channel) ? input.channel : 'text';

  db.prepare(`
    INSERT INTO cases (id, user_id, title, channel, language, raw_input, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'analyzing', ?, ?)
  `).run(
    caseId,
    userId,
    String(input.title || 'New note').slice(0, 90),
    channel,
    String(input.locale || 'en').slice(0, 20),
    input.text,
    now,
    now,
  );

  try {
    const injection = detectInjection(input.text);
    const reasoning = await reason({
      rawInput: injection.cleanText,
      channel,
      locale: input.locale,
      image: input.image,
    });

    const { draft, safety, grounding, findings, actions, confidence, needsReview } = assembleCase({
      input,
      injection,
      reasoning,
    });

    const update = db.prepare(`
      UPDATE cases SET title = ?, language = ?, status = 'ready', engine = ?, model = ?, latency_ms = ?,
        ai_intent = ?, risk_level = ?, decision_reason = ?, escalated = ?, summary = ?, patient_json = ?,
        confidence = ?, needs_review = ?, injection_flags = ?, error = ?, updated_at = ?
      WHERE id = ?
    `);

    db.exec('BEGIN');
    try {
      update.run(
        draft.title.slice(0, 90),
        draft.language?.slice(0, 20) || input.locale || 'en',
        reasoning.engine,
        reasoning.model,
        Date.now() - started,
        draft.intent,
        safety.riskLevel,
        safety.reason,
        safety.escalated ? 1 : 0,
        draft.summary,
        JSON.stringify(draft.patient ?? {}),
        confidence,
        needsReview ? 1 : 0,
        JSON.stringify(injection.flags),
        reasoning.degradedReason,
        nowIso(),
        caseId,
      );

      const insExtract = db.prepare(`
        INSERT INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const row of grounding.rows) {
        insExtract.run(uid(), caseId, row.kind, row.label, row.value, row.confidence,
          row.evidence, row.verified ? 1 : 0, row.note, row.position);
      }

      const insFinding = db.prepare(`
        INSERT INTO findings (id, case_id, severity, rule_id, title, detail, recommended_action, evidence, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const finding of findings) {
        insFinding.run(uid(), caseId, finding.severity, finding.ruleId, finding.title, finding.detail,
          finding.recommendedAction, finding.evidence, nowIso());
      }

      const insAction = db.prepare(`
        INSERT INTO actions (id, case_id, kind, title, detail, autonomy, status, payload, link, created_at, resolved_at)
        VALUES (?, ?, ?, ?, ?, ?, 'proposed', ?, NULL, ?, NULL)
      `);
      for (const action of actions) {
        insAction.run(uid(), caseId, action.kind, action.title, action.detail, action.autonomy,
          JSON.stringify(action.payload ?? {}), nowIso());
      }

      db.prepare(`
        INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, ?, 'case.analyzed', ?, ?, ?)
      `).run(
        userId,
        caseId,
        JSON.stringify(analysisAuditMeta({ reasoning, safety, findings, injection, startedAt: started })),
        ip,
        nowIso(),
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return getCaseForUser(caseId, userId);
  } catch (err) {
    db.prepare(`UPDATE cases SET status = 'failed', error = ?, updated_at = ? WHERE id = ?`)
      .run(String(err.message).slice(0, 300), nowIso(), caseId);
    throw err;
  }
}

export function getCaseForUser(caseId, userId) {
  const row = db.prepare(`${CASE_SELECT} WHERE id = ? AND user_id = ?`).get(caseId, userId);
  if (!row) return null;

  const extractions = db
    .prepare('SELECT * FROM extractions WHERE case_id = ? ORDER BY position')
    .all(caseId)
    .map(mapExtraction);
  const findings = db
    .prepare(
      "SELECT * FROM findings WHERE case_id = ? ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'moderate' THEN 2 ELSE 3 END, title",
    )
    .all(caseId)
    .map(mapFinding);
  const actions = db
    .prepare('SELECT * FROM actions WHERE case_id = ? ORDER BY autonomy, created_at')
    .all(caseId)
    .map(mapAction);
  const share = db
    .prepare('SELECT token, expires_at, revoked_at FROM shares WHERE case_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(caseId) ?? null;

  return { ...mapCase(row), extractions, findings, actions, share };
}

export function listCases(userId, { limit = 20, offset = 0 } = {}) {
  const rows = db
    .prepare(`
      SELECT id, title, channel, language, status, engine, risk_level, escalated, summary,
             confidence, needs_review, created_at, latency_ms
      FROM cases WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?
    `)
    .all(userId, limit, offset);
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM cases WHERE user_id = ?').get(userId);
  return { total, cases: rows.map(mapCaseListItem) };
}
