/**
 * Small utilities that quietly protect output quality.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { confidence, truncate, uid, token, HttpError } from '../../server/util.js';

test('confidence clamps to 0..1 and falls back on junk input', () => {
  assert.equal(confidence(0.62), 0.62);
  assert.equal(confidence(2), 1);
  assert.equal(confidence(-3), 0);
  assert.equal(confidence('0.4'), 0.4);
  assert.equal(confidence('not-a-number'), 0.5);
  assert.equal(confidence(undefined, 0.25), 0.25);
});

test('truncate keeps values inside the limit and marks the cut', () => {
  assert.equal(truncate('short', 10), 'short');
  assert.equal(truncate('exactlyten', 10), 'exactlyten');
  const clipped = truncate('a'.repeat(20), 10);
  assert.equal(clipped.length, 10);
  assert.ok(clipped.endsWith('…'));
  assert.equal(truncate(null, 5), '', 'nullish input becomes an empty string');
  assert.equal(truncate(undefined, 5), '');
});

test('uid and token are unique and URL-safe', () => {
  assert.notEqual(uid(), uid());
  assert.match(uid(), /^[0-9a-f-]{36}$/);
  assert.notEqual(token(), token());
  assert.match(token(), /^[A-Za-z0-9_-]+$/);
});

test('HttpError carries status, code and message', () => {
  const error = new HttpError(404, 'NOT_FOUND', 'Case not found.');
  assert.ok(error instanceof Error);
  assert.equal(error.status, 404);
  assert.equal(error.code, 'NOT_FOUND');
  assert.equal(error.message, 'Case not found.');
});
