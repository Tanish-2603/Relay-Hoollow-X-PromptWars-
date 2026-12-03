/**
 * Shapes raw aggregate rows into the JSON the Insights page consumes. The SQL
 * differs per runtime (sync node:sqlite vs async D1); the response contract does
 * not, so it lives here.
 */

/** Rough time a caregiver spends retelling history per handoff. Shown to users as an estimate. */
export const MINUTES_SAVED_PER_CASE = 18;

/**
 * Human-readable model name for the active AI mode.
 * @param {'gemini'|'openai-compatible'|'demo'} mode
 * @param {{ geminiModel?: string, model?: string }} models
 */
export function engineModelName(mode, { geminiModel, model } = {}) {
  if (mode === 'gemini') return geminiModel || 'gemini-2.5-flash';
  if (mode === 'openai-compatible') return model || 'custom';
  return 'relay-extractor-v2';
}

/**
 * @param {object} rows
 * @param {object} [rows.totals]        per-case aggregates (may be null for a new account)
 * @param {object} [rows.findings]      { total, caught }
 * @param {object} [rows.claims]        { verified, total }
 * @param {Array<{status: string, count: number}>} [rows.actionStats]
 */
export function shapeTotals({ totals, findings, claims, actionStats = [] } = {}) {
  const actions = Object.fromEntries(actionStats.map((row) => [row.status, row.count]));
  const cases = totals?.cases ?? 0;
  return {
    cases,
    emergencies: totals?.emergencies ?? 0,
    urgent: totals?.urgent ?? 0,
    escalated: totals?.escalated ?? 0,
    needsReview: totals?.needsReview ?? 0,
    avgConfidence: totals?.avgConfidence ?? 0,
    avgLatency: Math.round(totals?.avgLatency ?? 0),
    findings: findings?.total ?? 0,
    safetyCatches: findings?.caught ?? 0,
    actionsCompleted: actions.completed ?? 0,
    actionsPending: actions.proposed ?? 0,
    verifiedRate: claims?.total ? (claims.verified ?? 0) / claims.total : 0,
    minutesSaved: cases * MINUTES_SAVED_PER_CASE,
  };
}

/** First day included in the 14-day activity chart, as YYYY-MM-DD. */
export const activitySince = (now = Date.now()) => new Date(now - 13 * 86_400_000).toISOString().slice(0, 10);
