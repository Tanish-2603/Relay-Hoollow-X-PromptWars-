import { db, mapCase } from './db.js';
import { uid, nowIso } from './util.js';
import { detectInjection, runSafetyEngine } from './safety/engine.js';
import { buildExtractions, validateClinicalPlausibility } from './ai/verify.js';
import { reason } from './ai/reasoner.js';
import { planActions } from './actions.js';

const CASE_SELECT = `
  SELECT id, title, channel, language, raw_input, status, engine, model, latency_ms, ai_intent,
         risk_level, decision_reason, escalated, summary, patient_json, confidence, needs_review,
         injection_flags, error, created_at, updated_at
  FROM cases
`;

/**
 * Full pipeline: sanitise → model/heuristic → schema validation → grounding →
 * deterministic safety → action plan. Persisted atomically enough for a demo:
 * the case row is created first so a crash leaves a visible failed case rather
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

    const { draft } = reasoning;
    const plausibilityIssues = validateClinicalPlausibility(injection.cleanText, draft);
    const grounding = buildExtractions(injection.cleanText, draft);

    if (input.image && reasoning.imageSkipped) {
      grounding.rows.push({
        kind: 'document',
        label: 'Attached image',
        value: 'Photo attached but not read — no vision model configured. Paste the text, or add GEMINI_API_KEY.',
        confidence: 0,
        evidence: null,
        verified: false,
        note: 'Vision unavailable in this configuration.',
        position: grounding.rows.length,
      });
      grounding.needsReview = true;
    }

    const safety = runSafetyEngine({
      raw: input.text,
      draft,
      patient: draft.patient,
      aiIntent: draft.intent,
    });

    const allFindings = [...safety.findings];
    for (const issue of plausibilityIssues) {
      allFindings.push({
        severity: 'info',
        ruleId: 'VERIFY-CLAIM',
        title: 'Unsupported claim quarantined',
        detail: issue,
        recommendedAction: 'Check the source note before relying on this item.',
        evidence: null,
      });
    }
    if (injection.flags.length) {
      allFindings.push({
        severity: 'info',
        ruleId: 'SECURITY-INJECTION',
        title: 'Embedded instructions ignored',
        detail: `The note contained ${injection.flags.length} phrase${injection.flags.length > 1 ? 's' : ''} trying to instruct the system (${injection.flags
          .map((f) => f.code)
          .join(', ')}). They were neutralised before analysis and never executed.`,
        recommendedAction: 'No action needed. The clinical content was still extracted.',
        evidence: injection.flags[0].excerpt,
      });
    }

    const actions = planActions({
      riskLevel: safety.riskLevel,
      findings: allFindings,
      draft,
      locale: input.locale,
    });

    const verifiedRows = grounding.rows.filter((r) => r.verified).length;
    const totalRows = grounding.rows.length || 1;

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
        Number((verifiedRows / totalRows).toFixed(3)),
        grounding.needsReview || reasoning.degradedReason ? 1 : 0,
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
      for (const f of allFindings) {
        insFinding.run(uid(), caseId, f.severity, f.ruleId, f.title, f.detail, f.recommendedAction,
          f.evidence, nowIso());
      }

      const insAction = db.prepare(`
        INSERT INTO actions (id, case_id, kind, title, detail, autonomy, status, payload, link, created_at, resolved_at)
        VALUES (?, ?, ?, ?, ?, ?, 'proposed', ?, NULL, ?, NULL)
      `);
      for (const a of actions) {
        insAction.run(uid(), caseId, a.kind, a.title, a.detail, a.autonomy,
          JSON.stringify(a.payload ?? {}), nowIso());
      }

      db.prepare(`
        INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, ?, 'case.analyzed', ?, ?, ?)
      `).run(userId, caseId, JSON.stringify({
        engine: reasoning.engine,
        risk: safety.riskLevel,
        escalated: safety.escalated,
        findings: allFindings.length,
        latencyMs: Date.now() - started,
        injectedPhrasesBlocked: injection.flags.length,
      }), ip, nowIso());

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
  const item = mapCase(row);
  const extractions = db
    .prepare('SELECT * FROM extractions WHERE case_id = ? ORDER BY position')
    .all(caseId)
    .map((e) => ({
      id: e.id,
      kind: e.kind,
      label: e.label,
      value: e.value,
      confidence: e.confidence,
      evidence: e.evidence,
      verified: !!e.verified,
      note: e.note,
    }));
  const findings = db
    .prepare('SELECT * FROM findings WHERE case_id = ? ORDER BY CASE severity WHEN \'critical\' THEN 0 WHEN \'high\' THEN 1 WHEN \'moderate\' THEN 2 ELSE 3 END, title')
    .all(caseId)
    .map((f) => ({
      id: f.id,
      severity: f.severity,
      ruleId: f.rule_id,
      title: f.title,
      detail: f.detail,
      recommendedAction: f.recommended_action,
      evidence: f.evidence,
    }));
  const actions = db
    .prepare('SELECT * FROM actions WHERE case_id = ? ORDER BY autonomy, created_at')
    .all(caseId)
    .map((a) => ({
      id: a.id,
      kind: a.kind,
      title: a.title,
      detail: a.detail,
      autonomy: a.autonomy,
      status: a.status,
      payload: a.payload ? JSON.parse(a.payload) : {},
      link: a.link,
      createdAt: a.created_at,
      resolvedAt: a.resolved_at,
    }));

  return {
    ...item,
    extractions,
    findings,
    actions,
    share: db
      .prepare('SELECT token, expires_at, revoked_at FROM shares WHERE case_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(caseId) ?? null,
  };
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
  return {
    total,
    cases: rows.map((r) => ({
      id: r.id,
      title: r.title,
      channel: r.channel,
      language: r.language,
      status: r.status,
      engine: r.engine,
      riskLevel: r.risk_level,
      escalated: !!r.escalated,
      summary: r.summary,
      confidence: r.confidence,
      needsReview: !!r.needs_review,
      latencyMs: r.latency_ms,
      createdAt: r.created_at,
    })),
  };
}
