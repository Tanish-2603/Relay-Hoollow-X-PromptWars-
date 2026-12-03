import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { MINUTES_SAVED_PER_CASE, activitySince, engineModelName, shapeTotals } from '../../shared/analytics.js';
import { SCHEMA, SCHEMA_STATEMENTS } from '../../shared/schema.js';

test('an empty account yields zeroed totals instead of nulls', () => {
  const totals = shapeTotals({ totals: null, findings: null, claims: null });
  assert.equal(totals.cases, 0);
  assert.equal(totals.verifiedRate, 0);
  assert.equal(totals.minutesSaved, 0);
  assert.equal(totals.avgLatency, 0);
});

test('totals combine case, finding, claim and action aggregates', () => {
  const totals = shapeTotals({
    totals: { cases: 4, emergencies: 1, urgent: 2, escalated: 1, needsReview: 1, avgConfidence: 0.75, avgLatency: 812.6 },
    findings: { total: 9, caught: 3 },
    claims: { verified: 6, total: 8 },
    actionStats: [{ status: 'completed', count: 2 }, { status: 'proposed', count: 5 }],
  });
  assert.equal(totals.avgLatency, 813);
  assert.equal(totals.safetyCatches, 3);
  assert.equal(totals.actionsCompleted, 2);
  assert.equal(totals.actionsPending, 5);
  assert.equal(totals.verifiedRate, 0.75);
  assert.equal(totals.minutesSaved, 4 * MINUTES_SAVED_PER_CASE);
});

test('engineModelName reports the model for each mode', () => {
  assert.equal(engineModelName('gemini', { geminiModel: 'gemini-x' }), 'gemini-x');
  assert.equal(engineModelName('gemini', {}), 'gemini-2.5-flash');
  assert.equal(engineModelName('openai-compatible', { model: 'gpt-y' }), 'gpt-y');
  assert.equal(engineModelName('demo'), 'relay-extractor-v2');
});

test('the activity window covers the last 14 days inclusive', () => {
  assert.equal(activitySince(Date.UTC(2026, 11, 14, 8)), '2026-12-01');
});

test('the shared schema applies cleanly to SQLite and is idempotent', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA);
  db.exec(SCHEMA);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
  for (const expected of ['users', 'sessions', 'cases', 'extractions', 'findings', 'actions', 'shares', 'audit']) {
    assert.ok(tables.includes(expected), `missing table ${expected}`);
  }
});

test('statement-by-statement execution (the D1 path) builds the same tables', () => {
  const db = new DatabaseSync(':memory:');
  for (const sql of SCHEMA_STATEMENTS) db.exec(sql);
  const count = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get().n;
  assert.equal(count, 8);
});
