/**
 * Workers auth primitives — Web Crypto only, so they run unchanged in Node.
 * These cover the deployment path that bcrypt/jsonwebtoken cannot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  constantTimeEqual,
  issueCsrf,
  publicUser,
} from '../../worker/auth.js';

const SECRET = 'test-secret-longer-than-24-characters';

test('hashes with PBKDF2 at or below the Cloudflare iteration cap', async () => {
  const hash = await hashPassword('CorrectHorse123');
  const [scheme, iterations] = hash.split('$');
  assert.equal(scheme, 'pbkdf2');
  assert.ok(Number(iterations) <= 100_000, 'Cloudflare rejects iterations above 100,000');
  assert.equal(hash.split('$').length, 4);
});

test('never stores the plaintext password', async () => {
  const hash = await hashPassword('CorrectHorse123');
  assert.equal(hash.includes('CorrectHorse123'), false);
});

test('produces a different salt for the same password', async () => {
  const [a, b] = await Promise.all([hashPassword('CorrectHorse123'), hashPassword('CorrectHorse123')]);
  assert.notEqual(a, b);
});

test('verifies the right password and rejects the wrong one', async () => {
  const hash = await hashPassword('CorrectHorse123');
  assert.equal(await verifyPassword('CorrectHorse123', hash), true);
  assert.equal(await verifyPassword('correcthorse123', hash), false);
  assert.equal(await verifyPassword('CorrectHorse123', 'not-a-hash'), false);
  assert.equal(await verifyPassword('CorrectHorse123', null), false);
});

test('signs and verifies a JWT round trip', async () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  const token = await signJwt({ sub: 'user-1', jti: 'session-1', iss: 'relay', aud: 'relay-app', exp }, SECRET);
  const payload = await verifyJwt(token, SECRET);
  assert.equal(payload.sub, 'user-1');
  assert.equal(payload.jti, 'session-1');
});

test('rejects a token signed with another secret', async () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  const token = await signJwt({ sub: 'user-1', iss: 'relay', aud: 'relay-app', exp }, SECRET);
  await assert.rejects(() => verifyJwt(token, 'a-different-secret-value-here'));
});

test('rejects a tampered payload', async () => {
  const exp = Math.floor(Date.now() / 1000) + 60;
  const token = await signJwt({ sub: 'user-1', iss: 'relay', aud: 'relay-app', exp }, SECRET);
  const [header, , signature] = token.split('.');
  const forged = btoa(JSON.stringify({ sub: 'admin', iss: 'relay', aud: 'relay-app', exp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  await assert.rejects(() => verifyJwt(`${header}.${forged}.${signature}`, SECRET));
});

test('rejects expired tokens and wrong claims', async () => {
  const expired = await signJwt(
    { sub: 'user-1', iss: 'relay', aud: 'relay-app', exp: Math.floor(Date.now() / 1000) - 5 },
    SECRET,
  );
  await assert.rejects(() => verifyJwt(expired, SECRET), /expired/);

  const wrongIssuer = await signJwt(
    { sub: 'user-1', iss: 'somebody-else', aud: 'relay-app', exp: Math.floor(Date.now() / 1000) + 60 },
    SECRET,
  );
  await assert.rejects(() => verifyJwt(wrongIssuer, SECRET), /claims/);
});

test('rejects malformed tokens', async () => {
  await assert.rejects(() => verifyJwt('not.a.jwt', SECRET));
  await assert.rejects(() => verifyJwt('', SECRET));
});

test('compares tokens without short-circuiting on length or content', () => {
  assert.equal(constantTimeEqual('abcdef', 'abcdef'), true);
  assert.equal(constantTimeEqual('abcdef', 'abcdeg'), false);
  assert.equal(constantTimeEqual('abcdef', 'abcde'), false);
  assert.equal(constantTimeEqual(null, 'abcdef'), false);
});

test('issues unique URL-safe CSRF tokens', () => {
  const a = issueCsrf();
  const b = issueCsrf();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]+$/);
  assert.ok(a.length >= 24);
});

test('publicUser exposes profile fields but never the password hash', () => {
  const user = publicUser({
    id: 'u1',
    email: 'demo@relay.health',
    name: 'Amara Osei',
    role: 'caregiver',
    locale: 'English',
    onboarded_at: '2026-12-01T10:00:00.000Z',
    password_hash: 'pbkdf2$...',
    failed_logins: 0,
  });
  assert.equal(user.onboarded, true);
  assert.equal('password_hash' in user, false);
  assert.equal('failed_logins' in user, false);
  assert.equal(publicUser(null), null);
});
