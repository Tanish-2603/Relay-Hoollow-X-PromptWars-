/**
 * Action planner — autonomy levels are the product promise, so they are tested
 * rather than assumed. Nothing risky may ever be marked automatic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { planActions, emergencyNumber, urgentScript } from '../../shared/actions.js';

const finding = (overrides = {}) => ({
  severity: 'high',
  ruleId: 'REDFLAG-CHEST',
  title: 'Chest pain reported',
  detail: '',
  recommendedAction: '',
  evidence: null,
  ...overrides,
});

test('maps locales to the correct emergency number', () => {
  assert.equal(emergencyNumber('United Kingdom'), '999');
  assert.equal(emergencyNumber('US'), '911');
  assert.equal(emergencyNumber('India'), '112');
  assert.equal(emergencyNumber('Australia'), '000');
  assert.equal(emergencyNumber(''), '112', 'unknown locales get a safe default');
});

test('an emergency gets a human-only call action', () => {
  const actions = planActions({ riskLevel: 'emergency', findings: [finding({ severity: 'critical' })], draft: {}, locale: 'UK' });
  const call = actions.find((a) => a.kind === 'emergency_call');
  assert.ok(call, 'emergency call action expected');
  assert.equal(call.autonomy, 3, 'calling services can never be automatic');
  assert.equal(call.payload.tel, 'tel:999');
  assert.match(call.detail, /never places the call/i);
});

test('routine cases do not get an emergency call', () => {
  const actions = planActions({ riskLevel: 'routine', findings: [], draft: { intent: 'routine' }, locale: 'UK' });
  assert.equal(actions.some((a) => a.kind === 'emergency_call'), false);
  assert.ok(actions.some((a) => a.kind === 'appointment'));
});

test('no proposed action is automatic (L1) for anything that leaves the account', () => {
  const actions = planActions({ riskLevel: 'urgent', findings: [finding()], draft: {}, locale: 'UK' });
  for (const action of actions) {
    assert.ok(action.autonomy >= 2, `${action.kind} must require approval`);
  }
});

test('an interaction that needs a stop note produces a hold action', () => {
  const actions = planActions({
    riskLevel: 'emergency',
    findings: [
      finding({
        ruleId: 'INTERACTION-ANTICOAG-NSAID',
        title: 'Warfarin + Ibuprofen: major bleeding risk',
        severity: 'critical',
      }),
    ],
    draft: {},
    locale: 'UK',
  });
  const hold = actions.find((a) => a.kind === 'hold_medication');
  assert.ok(hold);
  assert.equal(hold.payload.medication, 'Ibuprofen', 'the NSAID is the one to stop, not the anticoagulant');
  assert.equal(hold.autonomy, 2);
});

test('social needs add a referral pack', () => {
  const actions = planActions({
    riskLevel: 'review',
    findings: [finding({ ruleId: 'SOCIAL-HOUSING', severity: 'high' })],
    draft: {},
    locale: 'UK',
  });
  assert.ok(actions.some((a) => a.kind === 'social_referral'));
});

test('every plan offers a revocable share action', () => {
  const actions = planActions({ riskLevel: 'routine', findings: [], draft: {}, locale: '' });
  assert.ok(actions.some((a) => a.kind === 'share'));
});

test('the urgency script stays factual and short', () => {
  const script = urgentScript(
    { patient: { age: 78 }, allergies: [{ name: 'Penicillin' }], medications: [{ name: 'Warfarin' }] },
    [finding({ severity: 'critical', title: 'Warfarin + Ibuprofen: major bleeding risk' })],
  );
  assert.match(script, /78 years old/);
  assert.match(script, /Penicillin/);
  assert.match(script, /Warfarin \+ Ibuprofen/);
  assert.equal(script.includes('undefined'), false);
});

test('the urgency script handles an unknown age', () => {
  assert.match(urgentScript({}, []), /age unknown/i);
});
