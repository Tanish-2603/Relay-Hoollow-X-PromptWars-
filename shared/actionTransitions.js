/**
 * Action state machine, shared by the Express API and the Cloudflare Worker.
 *
 *   proposed ──approve──▶ approved ──complete──▶ completed
 *       └──────decline──▶ declined ──complete──▶ completed
 *
 * Everything here is pure: no database, no HTTP. The routes only look the row
 * up, call these functions and persist the outcome, so the two runtimes cannot
 * disagree about what an approval means.
 */

export const ACTION_VERBS = Object.freeze(['approve', 'decline', 'complete']);

const STATUS_FOR_VERB = Object.freeze({
  approve: 'approved',
  decline: 'declined',
  complete: 'completed',
});

/** Raised for an illegal transition. Routes map `status`/`code` onto their own error type. */
export class TransitionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'TransitionError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Validates a transition and returns the status the action moves to.
 * @param {string} currentStatus  the action's present status
 * @param {string} verb           one of {@link ACTION_VERBS}
 * @throws {TransitionError}
 */
export function nextActionStatus(currentStatus, verb) {
  if (!ACTION_VERBS.includes(verb)) {
    throw new TransitionError(400, 'BAD_VERB', 'Unknown action transition.');
  }
  if (currentStatus === 'declined' && verb !== 'complete') {
    throw new TransitionError(409, 'ALREADY_DECLINED', 'This action was already declined.');
  }
  if (currentStatus === 'completed') {
    throw new TransitionError(409, 'ALREADY_DONE', 'This action is already complete.');
  }
  return STATUS_FOR_VERB[verb];
}

/**
 * Stored payloads are JSON written by us, but a corrupt row must degrade to
 * "no payload" rather than turn an approval into a 500.
 */
export function parsePayload(raw) {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** Fixed, locale-independent date so the draft reads the same on every runtime. */
export function formatDraftDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

const SOCIAL_REFERRAL_STEPS = [
  'Contact the local authority housing team and quote the notice date — keep a photo of the notice.',
  'Ask the GP surgery about an urgent inhaler supply and a prescription prepayment certificate.',
  'Ask about a social prescribing link worker; take the handoff link to that first conversation.',
];

const REMINDER_SCHEDULE = [
  '08:00 — morning medicines with food',
  '20:00 — evening medicines',
  'Sunday — weekly pill organiser refill',
];

/**
 * The follow-up material shown when an action is approved. Side effects that
 * need storage (creating a share link, recording a "do not take" row) stay in
 * the route; this only decides what the user is told.
 *
 * @param {{ kind: string, detail: string }} action
 * @param {{ createdAt?: string }} caseInfo
 * @returns {object|null}
 */
export function approvalExtras(action, { createdAt } = {}) {
  switch (action.kind) {
    case 'appointment':
      return {
        draft:
          `Hello — I'm writing about a case Relay reviewed on ${formatDraftDate(createdAt)}. ${action.detail} ` +
          'Please could we arrange a review?\n\n' +
          'The attached handoff has the medicines, allergies and the findings Relay flagged.',
      };
    case 'social_referral':
      return { steps: [...SOCIAL_REFERRAL_STEPS] };
    case 'reminder':
      return { schedule: [...REMINDER_SCHEDULE] };
    default:
      return null;
  }
}

/** Name recorded for a medicine hold when the planner did not supply one. */
export const FALLBACK_HOLD_MEDICATION = 'the flagged medicine';

/** Share links are valid for 72 hours. */
export const SHARE_TTL_HOURS = 72;
export const shareExpiry = (now = Date.now()) => new Date(now + SHARE_TTL_HOURS * 3_600_000).toISOString();
