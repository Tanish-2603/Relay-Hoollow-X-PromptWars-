import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShareView, isShareActive, isValidShareToken } from '../../shared/shareView.js';

const CASE = {
  id: 'case-1',
  userId: 'owner-1',
  title: 'Discharge papers',
  createdAt: '2026-12-02T09:30:00.000Z',
  riskLevel: 'emergency',
  escalated: true,
  decisionReason: 'Escalated by INTERACTION-ANTICOAG-NSAID.',
  summary: 'Warfarin plus ibuprofen.',
  confidence: 0.8,
  engine: 'heuristic',
  model: 'relay-extractor-v2',
  rawInput: 'SECRET raw clinical note',
  extractions: [{ kind: 'medication', value: 'Warfarin 5 mg', verified: true }],
  findings: [
    { severity: 'critical', title: 'Warfarin + Ibuprofen', detail: 'Bleeding risk.', recommendedAction: 'Call GP.' },
    { severity: 'info', title: 'Embedded instructions ignored', detail: 'internal security note' },
  ],
  actions: [],
};

test('the shared view never exposes the raw note, owner id or internal security notes', () => {
  const view = buildShareView(CASE, { expires_at: '2026-12-05T09:30:00.000Z' });
  const json = JSON.stringify(view);
  assert.ok(!json.includes('SECRET raw clinical note'));
  assert.ok(!json.includes('owner-1'));
  assert.ok(!json.includes('internal security note'));
  assert.equal(view.case.findings.length, 1);
  assert.equal(view.case.findings[0].severity, 'critical');
  assert.equal(view.expiresAt, '2026-12-05T09:30:00.000Z');
});

test('the shared view still carries the clinical content a recipient needs', () => {
  const { case: shared } = buildShareView(CASE, { expires_at: 'x' });
  assert.equal(shared.riskLevel, 'emergency');
  assert.equal(shared.extractions.length, 1);
  assert.match(shared.packet, /Warfarin/);
});

test('token validation accepts opaque url-safe tokens only', () => {
  assert.equal(isValidShareToken('a'.repeat(32)), true);
  assert.equal(isValidShareToken('A1_-'.repeat(8)), true);
  assert.equal(isValidShareToken('short'), false);
  assert.equal(isValidShareToken('a'.repeat(65)), false);
  assert.equal(isValidShareToken('../../etc/passwd'.padEnd(30, 'a')), false);
  assert.equal(isValidShareToken(undefined), false);
});

test('a share is active only while unrevoked and unexpired', () => {
  const now = Date.UTC(2026, 11, 3);
  const future = new Date(now + 1000).toISOString();
  const past = new Date(now - 1000).toISOString();
  assert.equal(isShareActive({ expires_at: future, revoked_at: null }, now), true);
  assert.equal(isShareActive({ expires_at: past, revoked_at: null }, now), false);
  assert.equal(isShareActive({ expires_at: future, revoked_at: past }, now), false);
  assert.equal(isShareActive(undefined, now), false);
});
