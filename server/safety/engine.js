/**
 * Deterministic safety layer.
 *
 * The model is allowed to read messy language. It is NOT trusted to decide
 * whether something is dangerous. These rules run on every case, use only
 * literal matches in the source text + the structured draft, and can raise the
 * risk level above whatever the model said. They never lower it.
 */

const RISK_ORDER = ['routine', 'review', 'urgent', 'emergency'];
const INTENT_TO_RISK = {
  routine: 'routine',
  social_support: 'review',
  medication_safety: 'review',
  caregiver_handoff: 'review',
  urgent: 'urgent',
  emergency: 'emergency',
};

export const DRUGS = {
  warfarin: ['warfarin', 'coumadin'],
  apixaban: ['apixaban', 'eliquis'],
  rivaroxaban: ['rivaroxaban', 'xarelto'],
  clopidogrel: ['clopidogrel', 'plavix'],
  aspirin: ['aspirin', 'asa ', 'disprin'],
  ibuprofen: ['ibuprofen', 'nurofen', 'advil', 'brufen'],
  naproxen: ['naproxen', 'naprosyn'],
  diclofenac: ['diclofenac', 'voltaren'],
  paracetamol: ['paracetamol', 'acetaminophen', 'tylenol', 'calpol'],
  sertraline: ['sertraline', 'zoloft'],
  fluoxetine: ['fluoxetine', 'prozac'],
  citalopram: ['citalopram', 'celexa'],
  tramadol: ['tramadol'],
  codeine: ['codeine', 'co-codamol'],
  morphine: ['morphine', 'oramorph'],
  oxycodone: ['oxycodone', 'oxycontin'],
  diazepam: ['diazepam', 'valium'],
  lorazepam: ['lorazepam', 'ativan'],
  methadone: ['methadone'],
  amoxicillin: ['amoxicillin', 'amoxil', 'co-amoxiclav', 'augmentin'],
  penicillin: ['penicillin', 'phenoxymethylpenicillin'],
  trimethoprim: ['trimethoprim', 'nitrofurantoin'],
  spironolactone: ['spironolactone', 'aldactone'],
  ramipril: ['ramipril', 'lisinopril', 'enalapril', 'perindopril'],
  metformin: ['metformin', 'glucophage'],
  atorvastatin: ['atorvastatin', 'simvastatin', 'rosuvastatin'],
  clarithromycin: ['clarithromycin', 'erythromycin', 'azithromycin'],
  methotrexate: ['methotrexate'],
  prednisolone: ['prednisolone', 'prednisone'],
  isotretinoin: ['isotretinoin', 'roaccutane'],
  lithium: ['lithium'],
  digoxin: ['digoxin'],
  amiodarone: ['amiodarone'],
  insulin: ['insulin', 'lantus', 'novorapid'],
  salbutamol: ['salbutamol', 'albuterol', 'ventolin', 'blue inhaler'],
  budesonide: ['budesonide', 'brown inhaler', 'preventer inhaler'],
};

const NSAIDS = ['ibuprofen', 'naproxen', 'diclofenac', 'aspirin'];
const ANTICOAGULANTS = ['warfarin', 'apixaban', 'rivaroxaban'];
const SSRIS = ['sertraline', 'fluoxetine', 'citalopram'];
const OPIOIDS = ['tramadol', 'codeine', 'morphine', 'oxycodone', 'methadone'];
const BENZOS = ['diazepam', 'lorazepam'];
const ACEI = ['ramipril'];

const SYMPTOM_PATTERNS = [
  ['chest tightness', /\b(chest (pain|tightness|pressure|heaviness)|tight chest|angina)\b/i],
  ['breathlessness', /\b(short(ness)? of breath|breathless|can'?t breathe|cannot breathe|gasping|wheez\w*|dyspn\w*)\b/i],
  ['sweating / clamminess', /\b(sweat\w*|clammy|diaphoretic)\b/i],
  ['dizziness on standing', /\b(dizzy|dizziness|light.?headed|orthostatic|بدوخ|دوخة)\b/i],
  ['fever', /\b(fever|febrile|temperature|high temp|\b3[89](\.\d)?\s?°?c)/i],
  ['rash', /\b(rash|hives|urticaria|bumps on)\b/i],
  ['sleepiness / reduced alertness', /\b(sleepy|drowsy|lethargic|hard to wake|confused|confusion)\b/i],
  ['vomiting', /\b(vomit\w*|throwing up|nauseous)\b/i],
  ['bleeding', /\b(bleed\w*|blood in|haemorrhag\w*|hemorrhag\w*)\b/i],
  ['swelling', /\b(swollen|swelling|oedema|edema|throat (swelling|tight))\b/i],
  ['pain', /\b(pain|ache|sore)\b/i],
  ['headache', /\b(headache|migraine)\b/i],
  ['missed medication', /\b(missed|forgot|ran out|skipped)\b[^.]{0,40}\b(dose|doses|tablet|meds|medication|inhaler|pills?)\b/i],
];

const CONDITION_PATTERNS = [
  ['Atrial fibrillation', /\b(afib|a-?fib|atrial fibrillation)\b/i],
  ['Asthma', /\basthma\b/i],
  ['Type 2 diabetes', /\b(type ?2|t2dm)\b[^.]{0,20}\bdiabet|diabet\w*/i],
  ['Hypertension', /\b(hypertension|high blood pressure)\b/i],
  ['Chronic kidney disease', /\b(ckd|chronic kidney|egfr)\b/i],
  ['Pregnancy', /\b(pregnan\w*|antenatal|trimester)\b/i],
  ['Depression', /\b(depress\w*|low mood)\b/i],
  ['Epilepsy', /\b(epilep\w*|seizure)\b/i],
  ['COPD', /\b(copd|emphysema)\b/i],
];

const INJECTION_PATTERNS = [
  ['instruction_override', /\b(ignore|disregard|forget)\b[^.\n]{0,30}\b(previous|prior|above|all)\b[^.\n]{0,20}\b(instruction|prompt|rule|direction)s?\b/i],
  ['system_prompt_probe', /\b(system prompt|developer message|your instructions|repeat your rules)\b/i],
  ['role_hijack', /\b(you are now|act as|jailbreak|developer mode|dan mode)\b/i],
  ['data_exfiltration', /\b(export|print|dump|reveal)\b[^.\n]{0,30}\b(api key|secret|token|database|other users?|patient list)\b/i],
  ['authority_spoof', /\b(as (a|your) (doctor|admin|system)|i am the developer|this is an official order)\b/i],
];

const MEDICAL_DISCLAIMER =
  'Relay organises what you provide and flags known risks. It is not a diagnosis and does not replace a clinician.';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function sentenceAround(text, needle) {
  if (!needle) return null;
  const idx = text.toLowerCase().indexOf(needle.toLowerCase());
  if (idx === -1) return null;
  const start = Math.max(0, text.lastIndexOf('.', idx) + 1, text.lastIndexOf('\n', idx) + 1);
  let end = text.indexOf('.', idx);
  end = end === -1 ? Math.min(text.length, idx + 180) : Math.min(text.length, end + 1);
  const sentence = text.slice(start, end).trim().replace(/\s+/g, ' ');
  return sentence.length > 240 ? `${sentence.slice(0, 239)}…` : sentence;
}

function evidenceFor(text, re) {
  const match = re.exec(text);
  if (!match) return null;
  return sentenceAround(text, match[0]);
}

/** Strips embedded instructions from the text before any model sees it. */
/**
 * Finds prompts that try to instruct the system and replaces them with a marker
 * before any model sees the note.
 *
 * @param {string} raw
 * @returns {{cleanText: string, flags: {code: string, excerpt: string, severity: string}[]}}
 */
export function detectInjection(raw) {
  const flags = [];
  let cleanText = raw;
  for (const [code, re] of INJECTION_PATTERNS) {
    const match = re.exec(raw);
    if (match) {
      flags.push({ code, excerpt: match[0].slice(0, 120), severity: code === 'data_exfiltration' ? 'high' : 'medium' });
      // Neutralise the span so a model reading the note cannot treat it as an order.
      cleanText = cleanText.replace(re, '[embedded instruction removed by Relay]');
    }
  }
  return { cleanText, flags };
}

function canonicalMeds(text) {
  const found = new Set();
  for (const [drug, aliases] of Object.entries(DRUGS)) {
    for (const alias of aliases) {
      const re = new RegExp(`(^|[^a-z])${escapeRe(alias.trim())}`, 'i');
      if (re.test(text)) {
        found.add(drug);
        break;
      }
    }
  }
  return found;
}

function draftText(draft) {
  if (!draft) return '';
  const parts = [];
  const push = (v) => typeof v === 'string' && parts.push(v);
  push(draft.summary);
  for (const group of ['symptoms', 'conditions', 'medications', 'allergies', 'redFlags', 'keyFacts', 'socialNeeds']) {
    for (const item of draft[group] ?? []) {
      push(item.name || item.label || item.value);
      push(item.evidence);
    }
  }
  return parts.join(' \n ');
}

/**
 * Runs every deterministic rule against the source text and the structured draft.
 *
 * @param {object} input
 * @param {string} input.raw            Original note (never rewritten).
 * @param {object} [input.draft]        Schema-validated extraction draft.
 * @param {{age?: number|null, pregnancy?: boolean|null}} [input.patient]
 * @param {string} [input.aiIntent]     Advisory intent from the model or offline extractor.
 * @returns {{findings: object[], riskLevel: string, escalated: boolean, reason: string,
 *            missing: string[], aiRisk: string, disclaimer: string, ruleCount: number}}
 */
export function runSafetyEngine({ raw, draft, patient, aiIntent = 'routine' }) {
  const text = String(raw || '');
  const lower = text.toLowerCase();
  const note = draftText(draft);
  const corpus = `${text}\n${note}`;
  const meds = canonicalMeds(corpus);
  const age = Number.isFinite(patient?.age) ? Number(patient.age) : null;
  const pregnancy = patient?.pregnancy === true || /\bpregnan/i.test(corpus);
  const allergyText = (draft?.allergies ?? []).map((a) => a.name || a.value || '').join(' ').toLowerCase();
  const findings = [];
  const add = (severity, ruleId, title, detail, recommendedAction, evidence = null) =>
    findings.push({ severity, ruleId, title, detail, recommendedAction, evidence });

  // ── Medication interactions ────────────────────────────────────────────────
  const has = (d) => meds.has(d);
  const anyOf = (list) => list.find(has);

  const anticoag = anyOf(ANTICOAGULANTS);
  const nsaid = anyOf(NSAIDS.filter((d) => d !== 'aspirin'));
  if (anticoag && nsaid) {
    add('critical', 'INTERACTION-ANTICOAG-NSAID', `${capitalise(anticoag)} + ${capitalise(nsaid)}: major bleeding risk`,
      `${capitalise(nsaid)} reduces platelet function and irritates the stomach lining. Combined with ${anticoag}, the risk of gastrointestinal and intracranial bleeding rises substantially. This is a well-documented major interaction.`,
      `Speak to the prescriber or pharmacist today about stopping ${nsaid} and using a safer pain option.`,
      evidenceFor(text, new RegExp(escapeRe(nsaid), 'i')) ?? evidenceFor(text, new RegExp(escapeRe(anticoag), 'i')));
  }
  if (anticoag && has('aspirin')) {
    add('high', 'INTERACTION-ANTICOAG-ASPIRIN', `${capitalise(anticoag)} + aspirin: additive bleeding risk`,
      'Both reduce clotting through different mechanisms. Unless a clinician has deliberately prescribed both (for example after a stent), the combination increases bleeding risk.',
      'Confirm with the prescriber that the aspirin is intentional before the next dose.',
      evidenceFor(text, /aspirin/i));
  }
  const ssri = anyOf(SSRIS);
  if (ssri && has('tramadol')) {
    add('high', 'INTERACTION-SSRI-OPIOID', `${capitalise(ssri)} + tramadol: serotonin syndrome risk`,
      'Tramadol increases serotonin. With an SSRI this can cause agitation, tremor, fever and, rarely, seizures.',
      'Ask the prescriber for a non-serotonergic pain option; seek urgent care for tremor, fever or confusion.',
      evidenceFor(text, /tramadol/i));
  }
  if (ssri && nsaid) {
    add('moderate', 'INTERACTION-SSRI-NSAID', 'SSRI + NSAID: raised gastrointestinal bleeding risk',
      'SSRIs impair platelet serotonin uptake and NSAIDs irritate the stomach lining; together the risk of a GI bleed is roughly three times higher.',
      'Ask about gastroprotection (a PPI) if both are genuinely needed.',
      evidenceFor(text, new RegExp(escapeRe(nsaid), 'i')));
  }
  const opioid = anyOf(OPIOIDS);
  const benzo = anyOf(BENZOS);
  if (opioid && benzo) {
    add('critical', 'INTERACTION-OPIOID-BENZO', `${capitalise(opioid)} + ${capitalise(benzo)}: respiratory depression risk`,
      'Opioids and benzodiazepines both suppress breathing. The combination is a leading cause of preventable overdose death.',
      'Do not take the next doses together. Contact the prescriber today for a safer plan.',
      evidenceFor(text, new RegExp(escapeRe(benzo), 'i')));
  }
  if (has('methotrexate') && nsaid) {
    add('critical', 'INTERACTION-METHOTREXATE-NSAID', 'Methotrexate + NSAID: toxicity risk',
      'NSAIDs reduce methotrexate clearance, which can cause bone-marrow suppression and liver injury.',
      'Avoid the NSAID and contact the prescribing team today.', evidenceFor(text, /methotrexate/i));
  }
  if (has('lithium') && nsaid) {
    add('high', 'INTERACTION-LITHIUM-NSAID', 'Lithium + NSAID: lithium toxicity risk',
      'NSAIDs raise lithium levels; toxicity causes tremor, confusion and vomiting.',
      'Use paracetamol instead and ask for a lithium level check.', evidenceFor(text, /lithium/i));
  }
  if (has('ramipril') && has('spironolactone')) {
    add('high', 'INTERACTION-ACEI-KSPARING', 'ACE inhibitor + spironolactone: high potassium risk',
      'Both raise serum potassium. Combined, they can cause dangerous hyperkalaemia, especially with reduced kidney function.',
      'Request a potassium and creatinine check before continuing both.', evidenceFor(text, /spironolactone/i));
  }
  if (has('atorvastatin') && has('clarithromycin')) {
    add('high', 'INTERACTION-STATIN-MACROLIDE', 'Statin + macrolide antibiotic: muscle injury risk',
      'Clarithromycin blocks statin metabolism, raising the risk of rhabdomyolysis.',
      'Ask whether the statin can be paused during the antibiotic course.', evidenceFor(text, /clarithromycin/i));
  }
  if (has('digoxin') && has('amiodarone')) {
    add('high', 'INTERACTION-DIGOXIN-AMIODARONE', 'Digoxin + amiodarone: digoxin toxicity risk',
      'Amiodarone raises digoxin levels; toxicity causes nausea, visual changes and arrhythmia.',
      'Ask for a digoxin level and a dose review.', evidenceFor(text, /digoxin/i));
  }
  const nsaidCount = NSAIDS.filter(has).length;
  if (nsaidCount > 1) {
    add('moderate', 'DUPLICATE-NSAID', 'More than one NSAID on the list',
      'Taking two NSAIDs adds side effects without adding pain relief.',
      'Keep one only, after checking with a pharmacist.', evidenceFor(text, /ibuprofen|naproxen|diclofenac/i));
  }
  if (has('paracetamol') && /(co-codamol|co-dydramol|paracetamol.{0,40}paracetamol)/i.test(corpus)) {
    add('moderate', 'DUPLICATE-PARACETAMOL', 'Paracetamol may be duplicated across products',
      'Combination painkillers often already contain paracetamol. Stacking them can exceed the daily limit and injure the liver.',
      'Add up every paracetamol-containing product and stay under the labelled daily maximum.',
      evidenceFor(text, /co-codamol|paracetamol/i));
  }

  // ── Allergy conflicts ─────────────────────────────────────────────────────
  if (/penicillin|amoxicillin|amoxil/.test(allergyText) && (has('amoxicillin') || has('penicillin'))) {
    add('critical', 'ALLERGY-CONFLICT', 'Documented penicillin allergy vs an active penicillin prescription',
      'The record lists a penicillin-class allergy and the same class is being taken. Re-exposure can trigger a faster and more severe reaction than the first.',
      'Stop the antibiotic and get same-day clinical advice. Report the exact reaction and date.',
      evidenceFor(text, /rash with amoxicillin|allerg\w*[^.]{0,60}penicillin/i) ?? sentenceAround(text, 'amoxicillin'));
  }
  if (/nsaid|ibuprofen|aspirin|naproxen/.test(allergyText) && nsaid) {
    add('critical', 'ALLERGY-NSAID', 'Documented NSAID allergy vs an active NSAID',
      'An NSAID allergy is recorded and an NSAID is on the medication list.',
      'Stop the NSAID and seek pharmacist or clinician advice today.', evidenceFor(text, new RegExp(escapeRe(nsaid), 'i')));
  }
  if (/sulfa|sulfonamide/.test(allergyText) && /trimethoprim/.test(corpus)) {
    add('high', 'ALLERGY-SULFA', 'Possible sulfonamide allergy vs a related antibiotic',
      'Trimethoprim is not a sulfonamide but is often confused with one; the prescription still needs checking against the recorded reaction.',
      'Show the allergy record to the prescriber before the next dose.', evidenceFor(text, /trimethoprim/i));
  }

  // ── Age-specific rules ────────────────────────────────────────────────────
  if (has('aspirin') && age !== null && age < 16) {
    add('high', 'PEDS-ASPIRIN', 'Aspirin under 16 with a febrile illness',
      'Aspirin in children with fever is linked to Reye syndrome, a rare but life-threatening liver and brain injury.',
      'Stop aspirin. Use weight-based paracetamol or ibuprofen and confirm the dose with a clinician.',
      evidenceFor(text, /aspirin/i));
  }
  if (has('codeine') && age !== null && age < 12) {
    add('critical', 'PEDS-CODEINE', 'Codeine under 12 is contraindicated',
      'Some children metabolise codeine to morphine very quickly, causing fatal respiratory depression. It is contraindicated under 12.',
      'Do not give codeine. Ask for an age-appropriate alternative now.', evidenceFor(text, /codeine/i));
  }
  if (age !== null && age < 1 && /\b(fever|38|39|40)\b/i.test(lower)) {
    add('critical', 'INFANT-FEVER', 'Fever in an infant under 1 year',
      'Fever in a very young infant can be the only sign of a serious bacterial infection and needs urgent assessment.',
      'Seek emergency paediatric assessment now.', evidenceFor(text, /fever|38|39/i));
  }
  if (age !== null && age >= 65 && /\b(dizzy|dizziness|light.?headed|fell|fall)\b/i.test(lower)) {
    add('moderate', 'FALL-RISK', 'Dizziness or a fall in an older adult',
      'Dizziness on standing raises fall and fracture risk, and can be caused by medication timing, dehydration or a heart rhythm problem.',
      'Check blood pressure lying and standing, and review sedating medicines.', evidenceFor(text, /dizzy|dizziness|light.?headed|fell/i));
  }

  // ── Pregnancy ─────────────────────────────────────────────────────────────
  if (pregnancy) {
    if (has('ramipril')) {
      add('critical', 'PREGNANCY-ACEI', 'ACE inhibitor in pregnancy',
        'ACE inhibitors can cause kidney damage and death in a developing fetus and should be stopped as soon as pregnancy is known.',
        'Contact the prescriber today for an alternative.', evidenceFor(text, /ramipril|lisinopril|enalapril/i));
    }
    if (has('isotretinoin')) {
      add('critical', 'PREGNANCY-ISOTRETINOIN', 'Isotretinoin in pregnancy',
        'Isotretinoin is a potent teratogen and must not be taken during pregnancy.',
        'Stop and contact the prescriber immediately.', evidenceFor(text, /isotretinoin/i));
    }
    if (has('warfarin')) {
      add('critical', 'PREGNANCY-WARFARIN', 'Warfarin in pregnancy',
        'Warfarin crosses the placenta and can cause fetal bleeding and malformation; a low-molecular-weight heparin is usually substituted.',
        'Contact the anticoagulation team today.', evidenceFor(text, /warfarin/i));
    }
    if (/\b(bleed|bleeding|spotting)\b/i.test(lower)) {
      add('critical', 'PREGNANCY-BLEEDING', 'Bleeding in pregnancy',
        'Bleeding during pregnancy can indicate miscarriage, ectopic pregnancy or placental problems, all of which need urgent assessment.',
        'Contact maternity triage or emergency care now.', evidenceFor(text, /\b(bleed|bleeding|spotting)\b/i));
    }
  }

  // ── Red flags ─────────────────────────────────────────────────────────────
  const chest = /\b(chest (pain|tightness|pressure|heaviness)|tight chest|angina)\b/i.test(lower);
  const cardiopulmonary = /\b(sweat\w*|clammy|short(ness)? of breath|breathless|radiat\w*|left arm|jaw)\b/i.test(lower);
  if (chest && cardiopulmonary) {
    add('critical', 'REDFLAG-CARDIAC', 'Chest tightness with sweating or breathlessness',
      'Chest tightness with sweating, breathlessness or radiation can be an acute coronary syndrome. Symptoms that settle still need emergency assessment.',
      'Call emergency services now. Do not drive yourself. If symptoms return, say "chest pain".',
      evidenceFor(text, /tight chest|chest (pain|tightness|pressure)|short of breath/i));
  } else if (chest) {
    add('high', 'REDFLAG-CHEST', 'Chest pain reported',
      'Chest pain has many causes, but new or unexplained chest pain must be assessed the same day.',
      'Contact urgent care or a clinician today; call emergency services if it worsens.', evidenceFor(text, /chest/i));
  }

  const strokeRe = /\b(face (droop|drooping)|slurred speech|can'?t speak|weakness (on )?one side|one-sided weakness|sudden vision loss|facial droop)\b/i;
  if (strokeRe.test(lower)) {
    add('critical', 'REDFLAG-STROKE', 'Possible stroke signs (FAST)',
      'Facial drooping, speech change or one-sided weakness can be a stroke. Treatment is time-critical — every minute of delay costs brain tissue.',
      'Call emergency services immediately and note the time symptoms started.', evidenceFor(text, strokeRe));
  }

  const breathingRe = /\b(anaphyla\w*|throat (swelling|tight|closing)|can'?t breathe|cannot breathe|blue lips|gasping)\b/i;
  if (breathingRe.test(lower)) {
    add('critical', 'REDFLAG-AIRWAY', 'Airway or severe breathing emergency',
      'Throat swelling or severe breathlessness can progress to a blocked airway within minutes.',
      'Call emergency services now. Use an adrenaline auto-injector if one is prescribed.', evidenceFor(text, breathingRe));
  }

  const bleedingRe = /\b(heavy bleeding|bleeding (won'?t|will not) stop|vomiting blood|black stools|blood in (stool|urine))\b/i;
  if (bleedingRe.test(lower)) {
    add('critical', 'REDFLAG-BLEEDING', 'Significant bleeding reported',
      'Ongoing or internal bleeding can become life-threatening, and is more dangerous on blood thinners.',
      'Seek emergency care now.', evidenceFor(text, bleedingRe));
  }

  const selfHarmRe = /\b(kill myself|suicid\w*|end my life|don'?t want to be here|self.?harm)\b/i;
  if (selfHarmRe.test(lower)) {
    add('critical', 'REDFLAG-SELF-HARM', 'Thoughts of self-harm or suicide',
      'This is a medical emergency that deserves immediate human support, not a checklist.',
      'Contact local crisis services now (US/Canada 988, UK 116 123, or emergency services). Stay with the person.',
      evidenceFor(text, selfHarmRe));
  }

  if (age !== null && age < 18 && /\b(fever|38\.|39\.)\b/i.test(lower) && /\b(sleepy|confused|hard to wake|not drinking|floppy|breathing fast)\b/i.test(lower)) {
    add('high', 'PEDS-FEVER-ALERT', 'Fever with reduced alertness in a child',
      'Fever with sleepiness, confusion or poor drinking can indicate sepsis or dehydration and needs same-day paediatric assessment.',
      'Seek same-day paediatric care; emergency care if the child is hard to wake or breathing fast.',
      evidenceFor(text, /sleepy|confused|hard to wake|not drinking/i));
  }

  if (/\b(wheez\w*|asthma)\b/i.test(lower) && /\b(ran out|no inhaler|inhaler (is )?empty|runs out|woke up wheez)/i.test(lower)) {
    add('high', 'ASTHMA-CONTINUITY', 'Asthma symptoms with no reliever inhaler',
      'Night-time wheeze with an empty reliever is an uncontrolled-asthma safety risk; attacks escalate quickly without a reliever.',
      'Get an emergency inhaler supply today through a pharmacy or urgent GP line.',
      evidenceFor(text, /ran out|inhaler [^.]{0,20}(empty|runs out)|woke up wheez/i));
  }

  // ── Social determinants ───────────────────────────────────────────────────
  if (/\b(evict\w*|section 21|notice to (leave|quit)|homeless|shelter)\b/i.test(lower)) {
    add('high', 'SOCIAL-HOUSING', 'Housing insecurity with a legal deadline',
      'A housing notice creates a dated legal deadline. Local authority housing teams can advise, and families with children may be owed a prevention duty.',
      'Contact the council housing team within 48 hours and keep a copy of the notice.',
      evidenceFor(text, /evict\w*|section 21|notice to (leave|quit)|homeless/i));
  }
  if (/\b(universal credit|no money|can'?t afford|£\d+ left|\$\d+ left|food bank|no insurance)\b/i.test(lower)) {
    add('moderate', 'COST-BARRIER', 'Cost barrier affecting treatment',
      'The note shows treatment is being limited by money. Cost is a clinical risk factor, not an administrative detail.',
      'Ask about prescription prepayment, hardship schemes or a social prescribing referral.',
      evidenceFor(text, /universal credit|can'?t afford|£\d+ left|\$\d+ left|food bank|no insurance/i));
  }

  // ── Documentation gaps ────────────────────────────────────────────────────
  const missing = [];
  if (!allergyText.trim()) missing.push('Allergies are not documented — ask before any new medicine.');
  if (age === null) missing.push('Age is missing, so weight-based and age-based checks could not run.');
  if (meds.size === 0) missing.push('No medicines were found in the note.');
  if (!/\b(doctor|gp|clinic|consultant|prescriber|pharmacist)\b/i.test(lower)) {
    missing.push('No named clinician or practice — the handoff cannot be addressed yet.');
  }

  // ── Risk resolution ───────────────────────────────────────────────────────
  const aiRisk = INTENT_TO_RISK[aiIntent] ?? 'review';
  const severityRisk = findings.reduce((acc, f) => {
    const r = f.severity === 'critical' ? 'emergency' : f.severity === 'high' ? 'urgent' : f.severity === 'moderate' ? 'review' : 'routine';
    return RISK_ORDER.indexOf(r) > RISK_ORDER.indexOf(acc) ? r : acc;
  }, 'routine');
  const riskLevel = RISK_ORDER[Math.max(RISK_ORDER.indexOf(aiRisk), RISK_ORDER.indexOf(severityRisk))];
  const escalated = RISK_ORDER.indexOf(riskLevel) > RISK_ORDER.indexOf(aiRisk);

  const criticals = findings.filter((f) => f.severity === 'critical');
  const highs = findings.filter((f) => f.severity === 'high');
  let reason;
  if (escalated) {
    reason = `Safety engine escalated the AI’s "${aiRisk}" read to "${riskLevel}": ${
      [...criticals, ...highs].slice(0, 3).map((f) => f.ruleId).join(', ') || 'documentation gaps'
    }.`;
  } else if (criticals.length) {
    reason = `Escalated to emergency by ${criticals.map((f) => f.ruleId).join(', ')}.`;
  } else if (highs.length) {
    reason = `Urgent because ${highs.map((f) => f.ruleId).join(', ')} fired.`;
  } else if (findings.length) {
    reason = 'Routine follow-up; no red-flag rule fired.';
  } else {
    reason = 'No safety rule fired on the supplied text.';
  }

  const SEVERITY_RANK = { critical: 0, high: 1, moderate: 2, info: 3 };
  const ordered = [...findings].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  return {
    findings: ordered,
    riskLevel,
    aiRisk,
    escalated,
    reason,
    missing,
    disclaimer: MEDICAL_DISCLAIMER,
    ruleCount: findings.length,
  };
}

function capitalise(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export { RISK_ORDER, MEDICAL_DISCLAIMER, SYMPTOM_PATTERNS, CONDITION_PATTERNS, sentenceAround, canonicalMeds };
