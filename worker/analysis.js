import { all, one, run, uid, nowIso, mapCase } from './db.js';
import { detectInjection, runSafetyEngine } from '../server/safety/engine.js';
import { buildExtractions, validateClinicalPlausibility } from '../server/ai/verify.js';
import { reason } from './ai.js';
import { planActions } from '../server/actions.js';

const CASE_COLUMNS = `id, title, channel, language, raw_input, status, engine, model, latency_ms, ai_intent,
  risk_level, decision_reason, escalated, summary, patient_json, confidence, needs_review,
  injection_flags, error, created_at, updated_at`;

export async function runPipeline(env, { userId, input, ip }) {
  const started = Date.now();
  const caseId = uid();
  const now = nowIso();
  const channel = ['text', 'voice', 'photo'].includes(input.channel) ? input.channel : 'text';

  await run(
    env.DB,
    `INSERT INTO cases (id, user_id, title, channel, language, raw_input, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'analyzing', ?, ?)`,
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
    const reasoning = await reason(env, {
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

    const statements = [
      env.DB.prepare(`
        UPDATE cases SET title = ?, language = ?, status = 'ready', engine = ?, model = ?, latency_ms = ?,
          ai_intent = ?, risk_level = ?, decision_reason = ?, escalated = ?, summary = ?, patient_json = ?,
          confidence = ?, needs_review = ?, injection_flags = ?, error = ?, updated_at = ?
        WHERE id = ?
      `).bind(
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
      ),
    ];

    for (const row of grounding.rows) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          uid(),
          caseId,
          row.kind,
          row.label,
          row.value,
          row.confidence,
          row.evidence,
          row.verified ? 1 : 0,
          row.note,
          row.position,
        ),
      );
    }

    for (const finding of allFindings) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO findings (id, case_id, severity, rule_id, title, detail, recommended_action, evidence, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          uid(),
          caseId,
          finding.severity,
          finding.ruleId,
          finding.title,
          finding.detail,
          finding.recommendedAction,
          finding.evidence,
          nowIso(),
        ),
      );
    }

    for (const action of actions) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO actions (id, case_id, kind, title, detail, autonomy, status, payload, link, created_at, resolved_at)
           VALUES (?, ?, ?, ?, ?, ?, 'proposed', ?, NULL, ?, NULL)`,
        ).bind(
          uid(),
          caseId,
          action.kind,
          action.title,
          action.detail,
          action.autonomy,
          JSON.stringify(action.payload ?? {}),
          nowIso(),
        ),
      );
    }

    statements.push(
      env.DB.prepare(
        "INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, ?, 'case.analyzed', ?, ?, ?)",
      ).bind(
        userId,
        caseId,
        JSON.stringify({
          engine: reasoning.engine,
          risk: safety.riskLevel,
          escalated: safety.escalated,
          findings: allFindings.length,
          latencyMs: Date.now() - started,
          injectedPhrasesBlocked: injection.flags.length,
        }),
        ip,
        nowIso(),
      ),
    );

    await env.DB.batch(statements);
    return getCaseForUser(env, caseId, userId);
  } catch (err) {
    await run(
      env.DB,
      "UPDATE cases SET status = 'failed', error = ?, updated_at = ? WHERE id = ?",
      String(err.message).slice(0, 300),
      nowIso(),
      caseId,
    );
    throw err;
  }
}

export async function getCaseForUser(env, caseId, userId) {
  const row = await one(env.DB, `SELECT ${CASE_COLUMNS} FROM cases WHERE id = ? AND user_id = ?`, caseId, userId);
  if (!row) return null;

  const [extractions, findings, actions, share] = await Promise.all([
    all(env.DB, 'SELECT * FROM extractions WHERE case_id = ? ORDER BY position', caseId),
    all(
      env.DB,
      `SELECT * FROM findings WHERE case_id = ?
       ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'moderate' THEN 2 ELSE 3 END, title`,
      caseId,
    ),
    all(env.DB, 'SELECT * FROM actions WHERE case_id = ? ORDER BY autonomy, created_at', caseId),
    one(
      env.DB,
      'SELECT token, expires_at, revoked_at FROM shares WHERE case_id = ? ORDER BY created_at DESC LIMIT 1',
      caseId,
    ),
  ]);

  return {
    ...mapCase(row),
    extractions: extractions.map((e) => ({
      id: e.id,
      kind: e.kind,
      label: e.label,
      value: e.value,
      confidence: e.confidence,
      evidence: e.evidence,
      verified: !!e.verified,
      note: e.note,
    })),
    findings: findings.map((f) => ({
      id: f.id,
      severity: f.severity,
      ruleId: f.rule_id,
      title: f.title,
      detail: f.detail,
      recommendedAction: f.recommended_action,
      evidence: f.evidence,
    })),
    actions: actions.map((a) => ({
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
    })),
    share: share ?? null,
  };
}

export async function listCases(env, userId, { limit = 20, offset = 0 } = {}) {
  const rows = await all(
    env.DB,
    `SELECT id, title, channel, language, status, engine, risk_level, escalated, summary,
            confidence, needs_review, created_at, latency_ms
     FROM cases WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    userId,
    limit,
    offset,
  );
  const total = await one(env.DB, 'SELECT COUNT(*) AS total FROM cases WHERE user_id = ?', userId);
  return {
    total: total?.total ?? 0,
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
