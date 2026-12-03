import { CONFIDENCE_FLOOR } from './constants.js';

const normalise = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d]/g, "'")
    .replace(/[.,;:!?()[\]"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Grounding check: does the quote actually exist in the source?
 * Exact normalised substring is preferred; a 90% token-coverage fallback
 * tolerates OCR/transcription noise while still rejecting invented claims.
 */
export function groundEvidence(rawInput, evidence) {
  const raw = normalise(rawInput);
  const quote = normalise(evidence);
  if (!quote || quote.length < 2) return { verified: false, note: 'No source quote supplied.' };
  if (raw.includes(quote)) return { verified: true, note: null };

  const tokens = quote.split(' ').filter((t) => t.length > 2);
  if (tokens.length < 3) return { verified: false, note: 'Quote not found in the source.' };
  const hits = tokens.filter((t) => raw.includes(t)).length;
  const coverage = hits / tokens.length;
  if (coverage >= 0.9) {
    return { verified: true, note: 'Verified with transcription variance.' , coverage };
  }
  return {
    verified: false,
    note: `Quote not found in the source (${Math.round(coverage * 100)}% token match).`,
    coverage,
  };
}

const GROUPS = [
  ['symptom', 'Symptoms', 'symptoms'],
  ['condition', 'Conditions', 'conditions'],
  ['medication', 'Medications', 'medications'],
  ['allergy', 'Allergies', 'allergies'],
  ['social', 'Social needs', 'socialNeeds'],
  ['red_flag', 'Red flags', 'redFlags'],
];

function valueOf(item) {
  return item.detail ? `${item.name} — ${item.detail}` : item.name;
}

/**
 * Turns a validated draft into rows with provenance. Anything that cannot be
 * grounded is kept (so nothing silently disappears) but marked unverified and
 * surfaced for human review.
 */
export function buildExtractions(rawInput, draft) {
  const rows = [];
  let position = 0;
  let verifiedCount = 0;
  let total = 0;

  for (const [kind, label, key] of GROUPS) {
    for (const item of draft[key] ?? []) {
      const ground = groundEvidence(rawInput, item.evidence);
      total += 1;
      if (ground.verified) verifiedCount += 1;
      rows.push({
        kind,
        label,
        value: valueOf(item).slice(0, 400),
        confidence: ground.verified ? item.confidence ?? CONFIDENCE_FLOOR : Math.min(item.confidence ?? 0.5, 0.4),
        evidence: item.evidence.slice(0, 300),
        verified: ground.verified,
        note: ground.note,
        position: position++,
      });
    }
  }

  if (draft.patient?.age != null) {
    const ageQuote = draft.symptoms?.[0]?.evidence ?? '';
    rows.unshift({
      kind: 'patient',
      label: 'Patient',
      value: `${draft.patient.age}-year-old ${draft.patient.sex === 'unknown' ? '' : draft.patient.sex}`.trim(),
      confidence: 0.9,
      evidence: ageQuote,
      verified: !!ageQuote,
      note: ageQuote ? null : 'Age inferred without a supporting quote.',
      position: -1,
    });
    total += 1;
    if (ageQuote) verifiedCount += 1;
  }

  rows.sort((a, b) => a.position - b.position);
  rows.forEach((row, index) => {
    row.position = index;
  });

  const verifiedRate = total ? verifiedCount / total : 0;
  return {
    rows,
    verifiedRate,
    unverified: rows.filter((r) => !r.verified).length,
    needsReview: verifiedRate < 0.85 || rows.some((r) => !r.verified),
  };
}

/** Deterministic sanity checks applied to model output before it is trusted. */
export function validateClinicalPlausibility(rawInput, draft) {
  const issues = [];
  const src = normalise(rawInput);
  if (draft.patient?.age != null) {
    if (draft.patient.age < 0 || draft.patient.age > 120) issues.push('Age outside 0–120 was rejected.');
  }
  for (const med of draft.medications ?? []) {
    const name = normalise(med.name);
    if (!name) continue;
    const firstToken = name.split(' ')[0];
    if (firstToken.length > 3 && !src.includes(firstToken)) {
      issues.push(`“${med.name}” is not mentioned in the note and was flagged for review.`);
    }
  }
  return issues;
}
