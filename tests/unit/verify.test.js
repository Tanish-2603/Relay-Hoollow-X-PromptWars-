/**
 * Grounding layer — the promise that every displayed claim is traceable to the
 * source, and that anything unverifiable is quarantined rather than hidden.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groundEvidence,
  buildExtractions,
  validateClinicalPlausibility,
} from '../../shared/ai/verify.js';

const SOURCE =
  'Mum is 78, on warfarin 5mg nightly. Knee pain so she has been taking ibuprofen 400mg three times a day. Allergy: penicillin (rash).';

test('verifies an exact quote regardless of case and punctuation', () => {
  assert.deepEqual(groundEvidence(SOURCE, 'Warfarin 5mg nightly.'), { verified: true, note: null });
});

test('accepts curly apostrophes and hyphens in the quote', () => {
  const raw = "She’s been taking ibuprofen — 400mg, three times a day.";
  assert.equal(groundEvidence(raw, "she's been taking ibuprofen").verified, true);
});

test('rejects an invented claim and explains why', () => {
  const result = groundEvidence(SOURCE, 'Bisoprolol 10mg every morning.');
  assert.equal(result.verified, false);
  assert.match(result.note, /not found in the source/i);
  assert.ok(result.coverage < 0.9);
});

test('rejects a quote shorter than two characters', () => {
  assert.deepEqual(groundEvidence(SOURCE, ' '), { verified: false, note: 'No source quote supplied.' });
});

test('rejects a short quote with too few tokens to tolerate noise', () => {
  assert.deepEqual(groundEvidence(SOURCE, 'aspirin daily'), {
    verified: false,
    note: 'Quote not found in the source.',
  });
});

test('tolerates OCR-style variance at 90% token coverage', () => {
  const quote = 'alpha bravo charlie delta echo foxtrot golf hotel india juliet';
  const raw = 'alpha bravo charlie delta echo foxtrot golf hotel india kappa';
  const result = groundEvidence(raw, quote);
  assert.equal(result.verified, true);
  assert.equal(result.note, 'Verified with transcription variance.');
  assert.equal(result.coverage, 0.9);
});

test('buildExtractions keeps unverified rows with a capped confidence', () => {
  const draft = {
    patient: { age: 78, sex: 'female' },
    symptoms: [{ name: 'Knee pain', evidence: 'Knee pain so she has been taking ibuprofen' }],
    medications: [
      { name: 'Ibuprofen', detail: '400mg three times a day', evidence: 'ibuprofen 400mg three times a day', confidence: 0.95 },
      { name: 'Bisoprolol', evidence: 'bisoprolol 10mg every morning', confidence: 0.9 },
    ],
    allergies: [],
    conditions: [],
    socialNeeds: [],
    redFlags: [],
  };
  const result = buildExtractions(SOURCE, draft);
  assert.equal(result.rows.length, 4, 'patient + symptom + 2 medications');
  assert.equal(result.rows[0].kind, 'patient');
  assert.equal(result.rows[0].verified, true);
  assert.equal(result.verifiedRate, 0.75);
  assert.equal(result.unverified, 1);
  assert.equal(result.needsReview, true);

  const quarantined = result.rows.find((r) => r.value.startsWith('Bisoprolol'));
  assert.equal(quarantined.verified, false);
  assert.ok(quarantined.confidence <= 0.4);
  assert.ok(quarantined.note);
});

test('buildExtractions marks a clean draft as reviewable-free', () => {
  const draft = {
    patient: { age: 78, sex: 'female' },
    symptoms: [{ name: 'Knee pain', evidence: 'Knee pain so she has been taking ibuprofen' }],
    medications: [{ name: 'Warfarin', evidence: 'warfarin 5mg nightly' }],
    allergies: [{ name: 'Penicillin', evidence: 'Allergy: penicillin (rash)' }],
  };
  const result = buildExtractions(SOURCE, draft);
  assert.equal(result.needsReview, false);
  assert.equal(result.verifiedRate, 1);
  assert.deepEqual(result.rows.map((r) => r.position), result.rows.map((_, i) => i));
});

test('buildExtractions handles an empty draft without dividing by zero', () => {
  const result = buildExtractions('Short note.', {});
  assert.deepEqual(result.rows, []);
  assert.equal(result.verifiedRate, 0);
  assert.equal(result.needsReview, true);
});

test('flags implausible ages and medicines absent from the note', () => {
  const issues = validateClinicalPlausibility('Mum is on warfarin.', {
    patient: { age: 140 },
    medications: [{ name: 'Bisoprolol' }, { name: 'Warfarin' }],
  });
  assert.equal(issues.length, 2);
  assert.match(issues[0], /Age outside/);
  assert.match(issues[1], /Bisoprolol/);
});

test('accepts a plausible draft', () => {
  assert.deepEqual(
    validateClinicalPlausibility('Mum is 78 on warfarin.', {
      patient: { age: 78 },
      medications: [{ name: 'Warfarin' }],
    }),
    [],
  );
});
