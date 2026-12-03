/**
 * Action planner.
 *
 * Autonomy levels:
 *  1 — Relay may do this on its own (local reminders, drafts it keeps private)
 *  2 — Relay prepares it, the user must approve (share link, handoff packet)
 *  3 — Human-only (calling emergency services, taking/stopping a medicine)
 */
const EMERGENCY_NUMBERS = [
  [/united kingdom|\buk\b|england|scotland|wales/i, '999'],
  [/united states|\bus\b|\busa\b|canada/i, '911'],
  [/india/i, '112'],
  [/australia/i, '000'],
];

export function emergencyNumber(locale = '') {
  return EMERGENCY_NUMBERS.find(([re]) => re.test(locale))?.[1] ?? '112';
}

const HOLD_RULES = [
  'INTERACTION-ANTICOAG-NSAID',
  'ALLERGY-CONFLICT',
  'ALLERGY-NSAID',
  'PEDS-ASPIRIN',
  'PEDS-CODEINE',
  'PREGNANCY-ACEI',
  'PREGNANCY-ISOTRETINOIN',
  'PREGNANCY-WARFARIN',
  'INTERACTION-OPIOID-BENZO',
];

/** The medicine to stop, read from the rule's own title. NSAIDs win over the drug it interacts with. */
const HOLD_DRUGS = [
  'ibuprofen',
  'naproxen',
  'diclofenac',
  'aspirin',
  'codeine',
  'amoxicillin',
  'penicillin',
  'ramipril',
  'isotretinoin',
  'warfarin',
  'tramadol',
  'oxycodone',
  'morphine',
  'methadone',
  'diazepam',
  'lorazepam',
];

function medicineToHold(findings) {
  for (const finding of findings) {
    if (!HOLD_RULES.includes(finding.ruleId)) continue;
    const named = HOLD_DRUGS.find((drug) => new RegExp(`\\b${drug}\\b`, 'i').test(finding.title));
    if (named) return named[0].toUpperCase() + named.slice(1);
  }
  return null;
}

export function planActions({ riskLevel, findings, draft, locale }) {
  const actions = [];
  const number = emergencyNumber(locale);
  const hasHold = findings.some((f) => HOLD_RULES.includes(f.ruleId));
  const medToHold = medicineToHold(findings);

  if (riskLevel === 'emergency') {
    actions.push({
      kind: 'emergency_call',
      title: `Call emergency services (${number})`,
      detail:
        'Your answers contain a red flag that needs a human now. This opens your phone dialler — Relay never places the call.',
      autonomy: 3,
      payload: { number, tel: `tel:${number}`, script: urgentScript(draft, findings) },
    });
  }
  if (riskLevel === 'emergency' || riskLevel === 'urgent') {
    actions.push({
      kind: 'handoff',
      title: 'Create a verified handoff packet',
      detail:
        'One page with the timeline, medicines, allergies, safety findings and the questions to ask. Generates an expiring read-only link you can show at triage.',
      autonomy: 2,
      payload: {},
    });
  }
  if (hasHold) {
    actions.push({
      kind: 'hold_medication',
      title: medToHold ? `Flag ${medToHold} as “do not take”` : 'Flag the unsafe medicine as “do not take”',
      detail:
        'Adds a stop note to the medication list and the printable packet, so the next clinician sees it before prescribing again.',
      autonomy: 2,
      payload: { medication: medToHold ?? null },
    });
  }
  if (riskLevel === 'routine' || riskLevel === 'review') {
    actions.push({
      kind: 'appointment',
      title: riskLevel === 'review' ? 'Request a review within 48 hours' : 'Book a routine review',
      detail:
        'Drafts a short message to the practice with the extracted facts attached, so you do not have to retell the story.',
      autonomy: 2,
      payload: { channel: 'gp-message' },
    });
  }
  if (['social_support', 'caregiver_handoff'].includes(draft?.intent) || findings.some((f) => f.ruleId.startsWith('SOCIAL') || f.ruleId.startsWith('COST'))) {
    actions.push({
      kind: 'social_referral',
      title: 'Build the support referral pack',
      detail:
        'A dated checklist for housing, prescription cost support and the practice, with the deadlines already calculated.',
      autonomy: 2,
      payload: {},
    });
  }
  actions.push({
    kind: 'share',
    title: 'Share a read-only link with someone you trust',
    detail:
      'Expires in 72 hours and can be revoked at any time. They see the plan, not your account or any other case.',
    autonomy: 2,
    payload: {},
  });

  return actions;
}

export function urgentScript(draft, findings) {
  const lines = [];
  const age = draft?.patient?.age;
  lines.push(age ? `Patient is ${age} years old.` : 'Patient age unknown.');
  if (draft?.allergies?.length) lines.push(`Allergies: ${draft.allergies.map((a) => a.name).join(', ')}.`);
  if (draft?.medications?.length) lines.push(`Medicines: ${draft.medications.map((m) => m.name).join(', ')}.`);
  const critical = findings.filter((f) => f.severity === 'critical').slice(0, 2);
  if (critical.length) lines.push(`Relay flagged: ${critical.map((f) => f.title).join('; ')}.`);
  return lines.join(' ');
}
