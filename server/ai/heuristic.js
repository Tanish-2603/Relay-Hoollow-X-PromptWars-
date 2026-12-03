import { DRUGS, SYMPTOM_PATTERNS, CONDITION_PATTERNS, detectInjection } from '../safety/engine.js';

/**
 * The offline extraction engine.
 *
 * This is not a mock: it really tokenises the note, finds medicines, ages,
 * doses, allergies, vitals and social needs, and quotes the exact source
 * sentence for each one. It is deliberately conservative — the grounding step
 * verifies every quote exactly as it would for a model.
 */

const clean = (s) => s.replace(/\s+/g, ' ').trim();

function sentencesOf(raw) {
  const byLine = raw.split(/\n+/).flatMap((line) => line.split(/(?<=[.!?؟])\s+/));
  return byLine.map(clean).filter((s) => s.length > 3);
}

const rx = (s) => new RegExp(s, 'i');

const DOSE = /(\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|g|ml|units?|iu))/i;
const FREQUENCY =
  /(once|twice|three times|four times|nightly|at night|daily|every \d+ hours|bd|tds|qds|od|[0-9]+\s?times)[^.,;\n]{0,28}/i;

export function heuristicDraft({ rawInput, locale, channel }) {
  const raw = String(rawInput || '');
  const lines = sentencesOf(raw);
  const firstMatch = (re) => lines.find((line) => re.test(line)) ?? null;
  const item = (name, detail, evidence, confidence = 0.8) => ({
    name: clean(name).slice(0, 150),
    detail: clean(detail || '').slice(0, 220),
    evidence: clean(evidence).slice(0, 280),
    confidence,
  });

  const medications = [];
  const seen = new Set();
  for (const [drug, aliases] of Object.entries(DRUGS)) {
    const hit = aliases.find((alias) => rx(`(^|[^a-z])${alias.trim()}`).test(raw));
    if (!hit) continue;
    const sentence = firstMatch(rx(`(^|[^a-z])${hit.trim()}`));
    if (!sentence || seen.has(drug)) continue;
    seen.add(drug);
    const dose = sentence.match(DOSE)?.[1] ?? '';
    const freq = sentence.match(FREQUENCY)?.[0] ?? '';
    medications.push(
      item(drug[0].toUpperCase() + drug.slice(1), [dose, freq].filter(Boolean).join(', '), sentence, 0.86),
    );
  }

  const symptoms = [];
  for (const [label, re] of SYMPTOM_PATTERNS) {
    const sentence = firstMatch(re);
    if (sentence && !symptoms.some((s) => s.name === label)) {
      const temp = sentence.match(/\b(3[5-9](?:\.\d)?)\s?°?c?\b/)?.[1];
      symptoms.push(item(label, temp ? `${temp} °C` : '', sentence, 0.8));
    }
  }

  const conditions = [];
  for (const [label, re] of CONDITION_PATTERNS) {
    const sentence = firstMatch(re);
    if (sentence && !conditions.some((c) => c.name === label)) {
      const detail = sentence.match(/egfr\s?\d+/i)?.[0] ?? '';
      conditions.push(item(label, detail, sentence, 0.84));
    }
  }

  const allergies = [];
  const allergySentence = firstMatch(/allerg|anaphyla|rash with|حساسية/i);
  if (allergySentence) {
    const known = ['penicillin', 'amoxicillin', 'sulfa', 'ibuprofen', 'aspirin', 'nuts', 'latex', 'codeine'];
    const named = known.find((a) => allergySentence.toLowerCase().includes(a));
    const reaction = /(rash|swelling|anaphyla|hives|breathless)/i.exec(allergySentence)?.[1] ?? '';
    allergies.push(
      item(named ? named[0].toUpperCase() + named.slice(1) : 'Allergy (unspecified)', reaction, allergySentence, 0.82),
    );
  }

  const socialNeeds = [];
  const socialPatterns = [
    ['Housing insecurity', /evict|section 21|notice to (leave|quit)|homeless|shelter/i],
    ['Cost barrier', /can'?t afford|no money|universal credit|food bank|no insurance|£\d+ left|\$\d+ left/i],
    ['Care access gap', /no gp|waiting list|can'?t get an appointment|no appointment until/i],
    ['Medication supply gap', /ran out|runs out|empty inhaler|no inhaler/i],
  ];
  for (const [label, re] of socialPatterns) {
    const sentence = firstMatch(re);
    if (sentence) socialNeeds.push(item(label, '', sentence, 0.86));
  }

  const vitals = [];
  const bpSentence = firstMatch(/\b\d{2,3}\s*(?:on|\/)\s*\d{2,3}\b/);
  if (bpSentence) {
    const bp = bpSentence.match(/\b\d{2,3}\s*(?:on|\/)\s*\d{2,3}\b/)[0];
    vitals.push(item('Blood pressure', bp, bpSentence, 0.9));
  }

  const ageMatch =
    raw.match(/\b(\d{1,3})\s?(?:-?\s?year[- ]old|y\/?o|yo|years? old|F\b|M\b)/i) ||
    raw.match(/(?:age|aged)\s?[:–-]?\s?(\d{1,3})/i) ||
    raw.match(/\((\d{1,3})\s?(?:سنة|سنه|عام)\)/);
  const age = ageMatch ? Number(ageMatch[1]) : null;

  const redFlags = [];
  const flagMap = [
    ['Chest tightness with sweating or breathlessness', /tight chest|chest (pain|tightness|pressure)/i],
    ['Possible stroke signs', /face droop|slurred speech|one.?sided weakness/i],
    ['Breathing emergency', /can'?t breathe|throat (swelling|tight)|gasping/i],
    ['Severe bleeding', /heavy bleeding|vomiting blood|black stools/i],
    ['Self-harm risk', /kill myself|suicid|end my life/i],
  ];
  for (const [label, re] of flagMap) {
    const sentence = firstMatch(re);
    if (sentence) redFlags.push(item(label, '', sentence, 0.88));
  }

  // Intent is advisory; the safety engine makes the final call.
  let intent = 'routine';
  if (redFlags.length) intent = 'emergency';
  else if (allergies.length && medications.length && /amoxicillin|penicillin/i.test(raw) && /allerg|rash/i.test(raw)) intent = 'urgent';
  else if (socialNeeds.length && socialNeeds.length >= medications.length) intent = 'social_support';
  else if (medications.length >= 2) intent = 'medication_safety';
  else if (/\b(dizzy|fever|pain|vomit|wheez)/i.test(raw)) intent = 'urgent';

  const who = age ? `${age}-year-old` : 'Patient';
  const conditionText = conditions.map((c) => c.name.toLowerCase()).slice(0, 2).join(' and ');
  const summary = [
    `${who}${conditionText ? ` with ${conditionText}` : ''}${medications.length ? `, on ${medications.length} recorded medicine${medications.length > 1 ? 's' : ''}` : ''}.`,
    symptoms.length ? `Reported: ${symptoms.map((s) => s.name.toLowerCase()).slice(0, 3).join(', ')}.` : '',
    socialNeeds.length ? `Social context matters here: ${socialNeeds[0].name.toLowerCase()}.` : '',
    'Read by Relay’s offline extractor — every claim is quoted from the note.',
  ].filter(Boolean).join(' ');

  const title = (() => {
    if (conditions[0]) return `${conditions[0].name} — ${age ? `age ${age}` : 'new note'}`.slice(0, 80);
    if (medications.length) return `Medication review — ${medications[0].name}`.slice(0, 80);
    const first = lines[0] ?? 'New note';
    return first.replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 70) || 'Untitled note';
  })();

  const questionsForClinician = [];
  if (medications.length >= 2) questionsForClinician.push('Are any of these medicines interacting, and should any be stopped today?');
  if (allergies.length) questionsForClinician.push(`Is the current prescription safe with the recorded ${allergies[0].name.toLowerCase()} allergy?`);
  if (symptoms.length) questionsForClinician.push(`What would make ${symptoms[0].name.toLowerCase()} an emergency rather than a wait-and-see symptom?`);
  if (socialNeeds.length) questionsForClinician.push('Can you refer us to housing, social prescribing or a prescription-cost scheme?');
  questionsForClinician.push('What should we monitor at home over the next 48 hours, and when should we call back?');

  const detection = detectInjection(raw);
  const language = /[\u0600-\u06FF]/.test(raw) ? 'ar' : /[\u0900-\u097F]/.test(raw) ? 'hi' : locale?.slice(0, 2) || 'en';

  return {
    draft: {
      title,
      language,
      intent,
      summary,
      patient: {
        age,
        sex: /\b(female|\bF\b|she|her|mum|mother|أمي)\b/i.test(raw) ? 'female' : /\b(male|\bM\b|he|his|father)\b/i.test(raw) ? 'male' : 'unknown',
        pregnancy: /pregnan|trimester|antenatal/i.test(raw) ? true : null,
      },
      symptoms: symptoms.slice(0, 12),
      conditions: conditions.slice(0, 10),
      medications: medications.slice(0, 20),
      allergies,
      socialNeeds: socialNeeds.slice(0, 6),
      redFlags,
      questionsForClinician: questionsForClinician.slice(0, 5),
      vitals,
    },
    blockedInstructions: detection.flags,
    channel,
  };
}

/** Additional rows the heuristic can offer that do not fit the draft groups. */
export function heuristicVitals(draft) {
  return draft.vitals ?? [];
}
