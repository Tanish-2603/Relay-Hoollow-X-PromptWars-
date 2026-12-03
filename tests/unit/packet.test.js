/**
 * Handoff packet — the artefact a clinician reads. It must be complete,
 * printable, and honest about unverified rows.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPacket, buildQuestions } from '../../shared/packet.js';

const CASE = {
  title: 'Discharge papers — Mum (78)',
  createdAt: '2026-12-02T09:30:00.000Z',
  riskLevel: 'emergency',
  escalated: true,
  engine: 'llm',
  model: 'gemini-2.5-flash',
  latencyMs: 840,
  confidence: 0.82,
  decisionReason: 'Escalated by INTERACTION-ANTICOAG-NSAID.',
  summary: '78-year-old on warfarin also taking ibuprofen.',
  rawInput: 'Private source note that should not leak by default.',
  extractions: [
    { kind: 'patient', value: 'Margaret H., 78-year-old female', verified: true },
    { kind: 'medication', value: 'Warfarin 5 mg nightly', verified: true },
    { kind: 'medication', value: 'Bisoprolol 10 mg', verified: false },
  ],
  findings: [
    {
      severity: 'critical',
      title: 'Warfarin + Ibuprofen: major bleeding risk',
      detail: 'Combined bleeding risk.',
      recommendedAction: 'Speak to the prescriber today.',
      evidence: 'warfarin 5mg nightly',
    },
  ],
  actions: [{ status: 'proposed', title: 'Call emergency services (999)', autonomy: 3 }],
};

test('marks the packet as a verified handoff with the risk decision', () => {
  const packet = buildPacket(CASE);
  assert.match(packet, /RELAY — VERIFIED INTAKE HANDOFF/);
  assert.match(packet, /Risk:\s+EMERGENCY \(escalated by safety engine\)/);
  assert.match(packet, /WHY THIS RISK LEVEL/);
  assert.match(packet, /INTERACTION-ANTICOAG-NSAID/);
  assert.match(packet, /82% of extracted claims matched the source/);
});

test('labels unverified rows instead of quietly dropping them', () => {
  const packet = buildPacket(CASE);
  assert.match(packet, /Bisoprolol 10 mg {3}\[UNVERIFIED — needs human check\]/);
  assert.doesNotMatch(packet, /Warfarin 5 mg nightly {3}\[UNVERIFIED/);
});

test('includes the safety findings with their source quote', () => {
  const packet = buildPacket(CASE);
  assert.match(packet, /\[CRITICAL\] Warfarin \+ Ibuprofen/);
  assert.match(packet, /Action: Speak to the prescriber today\./);
  assert.match(packet, /Source: "warfarin 5mg nightly"/);
});

test('omits the raw note unless explicitly requested', () => {
  assert.doesNotMatch(buildPacket(CASE), /Private source note/);
  assert.match(buildPacket(CASE, { includeRaw: true }), /Private source note/);
});

test('always ends with the non-diagnostic disclaimer', () => {
  const packet = buildPacket(CASE);
  assert.match(packet, /not a\ndiagnosis and does not replace clinical judgement/);
});

test('survives a sparse case without printing undefined', () => {
  const packet = buildPacket({
    title: 'Minimal',
    createdAt: '2026-12-02T09:30:00.000Z',
    riskLevel: 'routine',
    engine: 'demo',
    extractions: [],
    findings: [],
  });
  assert.equal(packet.includes('undefined'), false);
  assert.match(packet, /No rule fired\./);
});

test('buildQuestions asks about interactions when several medicines exist', () => {
  const questions = buildQuestions(CASE);
  assert.ok(questions.some((q) => /interacting/.test(q)));
  assert.ok(questions.some((q) => /Bisoprolol|Warfarin/.test(q)));
  assert.ok(questions.length <= 5);
});
