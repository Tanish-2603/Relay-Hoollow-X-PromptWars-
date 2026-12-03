import { buildPacket, buildQuestions } from './packet.js';

/**
 * The public, read-only view of a shared case. Built once for both runtimes so
 * the privacy boundary is defined in exactly one place:
 *
 *  - no account identity, no user id, no other cases;
 *  - no raw source note (the packet is built with `includeRaw: false`);
 *  - security notes about blocked instructions (`info` findings) stay with the
 *    owner — a recipient of a handoff gets clinical content only.
 *
 * @param {object} item   full case as returned by `getCaseForUser`
 * @param {{ expires_at: string }} share  the share row
 */
export function buildShareView(item, share) {
  const findings = item.findings.filter((finding) => finding.severity !== 'info');
  const safeItem = { ...item, findings };
  return {
    expiresAt: share.expires_at,
    case: {
      title: item.title,
      createdAt: item.createdAt,
      riskLevel: item.riskLevel,
      escalated: item.escalated,
      decisionReason: item.decisionReason,
      summary: item.summary,
      confidence: item.confidence,
      engine: item.engine,
      model: item.model,
      findings,
      extractions: item.extractions,
      questions: buildQuestions(safeItem),
      packet: buildPacket(safeItem, { includeRaw: false }),
    },
  };
}

/** Share tokens are opaque URL-safe strings; anything else is rejected before a DB lookup. */
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;
export const isValidShareToken = (token) => SHARE_TOKEN_PATTERN.test(String(token ?? ''));

/** A share is usable only while unrevoked and unexpired. */
export function isShareActive(share, now = Date.now()) {
  return Boolean(share) && !share.revoked_at && new Date(share.expires_at).getTime() > now;
}
