import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_VERBS,
  TransitionError,
  approvalExtras,
  formatDraftDate,
  nextActionStatus,
  parsePayload,
  shareExpiry,
} from '../../shared/actionTransitions.js';

test('maps each verb onto its resulting status', () => {
  assert.equal(nextActionStatus('proposed', 'approve'), 'approved');
  assert.equal(nextActionStatus('proposed', 'decline'), 'declined');
  assert.equal(nextActionStatus('approved', 'complete'), 'completed');
});

test('a declined action can still be completed but not re-approved', () => {
  assert.equal(nextActionStatus('declined', 'complete'), 'completed');
  assert.throws(() => nextActionStatus('declined', 'approve'), { code: 'ALREADY_DECLINED', status: 409 });
  assert.throws(() => nextActionStatus('declined', 'decline'), { code: 'ALREADY_DECLINED', status: 409 });
});

test('a completed action is final for every verb', () => {
  for (const verb of ACTION_VERBS) {
    assert.throws(() => nextActionStatus('completed', verb), { code: 'ALREADY_DONE', status: 409 });
  }
});

test('rejects an unknown verb with a 400 TransitionError', () => {
  assert.throws(() => nextActionStatus('proposed', 'delete'), (err) => {
    assert.ok(err instanceof TransitionError);
    assert.equal(err.status, 400);
    assert.equal(err.code, 'BAD_VERB');
    return true;
  });
});

test('parsePayload tolerates missing, corrupt and non-object JSON', () => {
  assert.deepEqual(parsePayload(null), {});
  assert.deepEqual(parsePayload(''), {});
  assert.deepEqual(parsePayload('{not json'), {});
  assert.deepEqual(parsePayload('[1,2]'), {});
  assert.deepEqual(parsePayload('"text"'), {});
  assert.deepEqual(parsePayload('{"medication":"ibuprofen"}'), { medication: 'ibuprofen' });
});

test('formatDraftDate is locale- and timezone-independent', () => {
  assert.equal(formatDraftDate('2026-12-02T23:59:00.000Z'), '2 December 2026');
  assert.equal(formatDraftDate('not a date'), 'recently');
  assert.equal(formatDraftDate(undefined), 'recently');
});

test('approvalExtras builds the appointment draft from the action detail', () => {
  const extra = approvalExtras(
    { kind: 'appointment', detail: 'Review the warfarin dose.' },
    { createdAt: '2026-12-02T09:30:00.000Z' },
  );
  assert.match(extra.draft, /reviewed on 2 December 2026\. Review the warfarin dose\./);
  assert.match(extra.draft, /attached handoff/);
});

test('approvalExtras returns steps, a schedule, or nothing by kind', () => {
  assert.equal(approvalExtras({ kind: 'social_referral' }).steps.length, 3);
  assert.equal(approvalExtras({ kind: 'reminder' }).schedule.length, 3);
  assert.equal(approvalExtras({ kind: 'emergency_call' }), null);
});

test('approvalExtras hands out copies so callers cannot mutate shared constants', () => {
  const first = approvalExtras({ kind: 'reminder' });
  first.schedule.push('tampered');
  assert.equal(approvalExtras({ kind: 'reminder' }).schedule.length, 3);
});

test('share links expire 72 hours after creation', () => {
  const now = Date.UTC(2026, 11, 3, 12, 0, 0);
  assert.equal(shareExpiry(now), '2026-12-06T12:00:00.000Z');
});
