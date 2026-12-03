/**
 * Case assembly shared by both runtimes.
 *
 * The product runs twice: `server/` on Node (SQLite, Express) and `worker/` on
 * Cloudflare (D1, Hono). Only the storage and HTTP layers differ, so every
 * decision between "we have a model draft" and "we have rows to persist" lives
 * here, once. Nothing in `shared/` imports from `server/` or `worker/`: the
 * dependency arrow only points inwards, which is what keeps the Worker bundle
 * free of Node-only code and the two deployments from drifting.
 */
import { runSafetyEngine } from './safety/engine.js';
import { buildExtractions, validateClinicalPlausibility } from './ai/verify.js';
import { planActions } from './actions.js';

/**
 * Stages 2–5 — ground the draft, run the deterministic safety engine and plan
 * the actions. The result is everything the persistence layer needs.
 *
 * @param {object} params
 * @param {{ text: string, channel: string, locale?: string, image?: object }} params.input
 * @param {{ cleanText: string, flags: Array<object> }} params.injection result of detectInjection()
 * @param {{ draft: object, engine: string, model: string, degradedReason?: string|null, imageSkipped?: boolean }} params.reasoning
 * @returns {{
 *   draft: object,
 *   safety: { riskLevel: string, reason: string, escalated: boolean, findings: Array<object> },
 *   grounding: { rows: Array<object>, needsReview: boolean },
 *   findings: Array<object>,
 *   actions: Array<object>,
 *   confidence: number,
 *   needsReview: boolean,
 * }}
 */
export function assembleCase({ input, injection, reasoning }) {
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

  const findings = [
    ...safety.findings,
    ...plausibilityFindings(plausibilityIssues),
    ...injectionFindings(injection.flags),
  ];

  const actions = planActions({
    riskLevel: safety.riskLevel,
    findings,
    draft,
    locale: input.locale,
  });

  const verifiedRows = grounding.rows.filter((row) => row.verified).length;
  const totalRows = grounding.rows.length || 1;

  return {
    draft,
    safety,
    grounding,
    findings,
    actions,
    confidence: Number((verifiedRows / totalRows).toFixed(3)),
    needsReview: Boolean(grounding.needsReview || reasoning.degradedReason),
  };
}

/** Plausibility problems are surfaced as low-severity findings, never dropped. */
function plausibilityFindings(issues) {
  return issues.map((issue) => ({
    severity: 'info',
    ruleId: 'VERIFY-CLAIM',
    title: 'Unsupported claim quarantined',
    detail: issue,
    recommendedAction: 'Check the source note before relying on this item.',
    evidence: null,
  }));
}

/** A blocked prompt-injection attempt is reported, never silently swallowed. */
function injectionFindings(flags) {
  if (!flags.length) return [];
  const plural = flags.length > 1 ? 's' : '';
  return [
    {
      severity: 'info',
      ruleId: 'SECURITY-INJECTION',
      title: 'Embedded instructions ignored',
      detail: `The note contained ${flags.length} phrase${plural} trying to instruct the system (${flags
        .map((flag) => flag.code)
        .join(', ')}). They were neutralised before analysis and never executed.`,
      recommendedAction: 'No action needed. The clinical content was still extracted.',
      evidence: flags[0].excerpt,
    },
  ];
}

/**
 * The audit payload written for every analysed case.
 * @param {object} params
 * @param {object} params.reasoning
 * @param {object} params.safety
 * @param {Array<object>} params.findings
 * @param {{ flags: Array<object> }} params.injection
 * @param {number} params.startedAt epoch milliseconds when the case began
 */
export function analysisAuditMeta({ reasoning, safety, findings, injection, startedAt }) {
  return {
    engine: reasoning.engine,
    risk: safety.riskLevel,
    escalated: safety.escalated,
    findings: findings.length,
    latencyMs: Date.now() - startedAt,
    injectedPhrasesBlocked: injection.flags.length,
  };
}
