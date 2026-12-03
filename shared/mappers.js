/**
 * Row mappers: the single place that knows how snake_case database columns
 * become the camelCase shape the client consumes. Both the SQLite API and the
 * D1 Worker return identical JSON because both use these functions.
 */

/** @returns {object} a full case as the client expects it */
export function mapCase(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    channel: row.channel,
    language: row.language,
    rawInput: row.raw_input,
    status: row.status,
    engine: row.engine,
    model: row.model,
    latencyMs: row.latency_ms,
    aiIntent: row.ai_intent,
    riskLevel: row.risk_level,
    decisionReason: row.decision_reason,
    escalated: Boolean(row.escalated),
    summary: row.summary,
    patient: row.patient_json ? JSON.parse(row.patient_json) : null,
    confidence: row.confidence,
    needsReview: Boolean(row.needs_review),
    injectionFlags: row.injection_flags ? JSON.parse(row.injection_flags) : [],
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** @returns {object} an extraction as the client expects it */
export function mapExtraction(row) {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    value: row.value,
    confidence: row.confidence,
    evidence: row.evidence,
    verified: Boolean(row.verified),
    note: row.note,
  };
}

/** @returns {object} a safety finding as the client expects it */
export function mapFinding(row) {
  return {
    id: row.id,
    severity: row.severity,
    ruleId: row.rule_id,
    title: row.title,
    detail: row.detail,
    recommendedAction: row.recommended_action,
    evidence: row.evidence,
  };
}

/** @returns {object} a proposed action as the client expects it */
export function mapAction(row) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    detail: row.detail,
    autonomy: row.autonomy,
    status: row.status,
    payload: row.payload ? JSON.parse(row.payload) : {},
    link: row.link,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

/** @returns {object} a row in the case history list */
export function mapCaseListItem(row) {
  return {
    id: row.id,
    title: row.title,
    channel: row.channel,
    language: row.language,
    status: row.status,
    engine: row.engine,
    riskLevel: row.risk_level,
    escalated: Boolean(row.escalated),
    summary: row.summary,
    confidence: row.confidence,
    needsReview: Boolean(row.needs_review),
    latencyMs: row.latency_ms,
    createdAt: row.created_at,
  };
}
