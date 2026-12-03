import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTrustProxy } from '../../server/config.js';

test('defaults to trusting no proxy', () => {
  assert.equal(resolveTrustProxy(undefined), false);
  assert.equal(resolveTrustProxy(''), false);
  assert.equal(resolveTrustProxy('false'), false);
});

test('accepts a hop count', () => {
  assert.equal(resolveTrustProxy('1'), 1);
  assert.equal(resolveTrustProxy(' 2 '), 2);
});

test('accepts a named range such as loopback', () => {
  assert.equal(resolveTrustProxy('loopback'), 'loopback');
});

test('refuses a bare "true", which would let clients spoof X-Forwarded-For', () => {
  assert.equal(resolveTrustProxy('true'), false);
});
