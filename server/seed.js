import bcrypt from 'bcryptjs';
import { uid, nowIso } from './util.js';
import { DEMO_CASES } from '../shared/demo-cases.js';

export { DEMO_CASES };

export async function seedDemoData(db) {
  const passwordHash = await bcrypt.hash('RelayDemo!2026', 10);
  const adminHash = await bcrypt.hash('RelayAdmin!2026', 10);
  const now = nowIso();

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, name, password_hash, role, locale, onboarded_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertUser.run(
    uid(), 'demo@relay.health', 'Amara Osei', passwordHash, 'caregiver', 'English', now, now,
  );
  insertUser.run(
    uid(), 'admin@relay.health', 'Relay Ops', adminHash, 'admin', 'English', now, now,
  );
  insertUser.run(
    uid(), 'clinician@relay.health', 'Dr. Idris Khan', await bcrypt.hash('RelayClinic!2026', 10),
    'clinician', 'English', now, now,
  );

  const demo = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@relay.health');

  const insertCase = db.prepare(`
    INSERT INTO cases (id, user_id, title, channel, language, raw_input, status, engine, model,
      latency_ms, ai_intent, risk_level, decision_reason, escalated, summary, patient_json,
      confidence, needs_review, injection_flags, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'ready', 'demo', 'relay-heuristic-v2', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertExtraction = db.prepare(`
    INSERT INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, NULL, ?)
  `);
  const insertFinding = db.prepare(`
    INSERT INTO findings (id, case_id, severity, rule_id, title, detail, recommended_action, evidence, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAction = db.prepare(`
    INSERT INTO actions (id, case_id, kind, title, detail, autonomy, status, payload, link, created_at, resolved_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `);

  // Oldest case first so the history list reads like a real week of caregiving.
  const offsets = [5, 3, 2, 0];
  DEMO_CASES.forEach((entry, index) => {
    const caseId = uid();
    const createdAt = new Date(Date.now() - offsets[index] * 86_400_000 - (index + 1) * 3_600_000).toISOString();
    const age = [78, 4, 68, 41][index];
    insertCase.run(
      caseId,
      demo.id,
      entry.title,
      entry.channel,
      entry.language,
      entry.raw,
      980 + index * 240,
      entry.intent,
      entry.risk,
      entry.reason,
      entry.escalated ? 1 : 0,
      entry.summary,
      JSON.stringify({ age, sex: index === 1 ? 'female' : index === 0 ? 'female' : 'unknown', pregnancy: null }),
      entry.confidence,
      index === 2 ? 1 : 0,
      index === 3 ? JSON.stringify([]) : null,
      createdAt,
      createdAt,
    );
    entry.extractions.forEach(([kind, label, value, conf, evidence], position) => {
      insertExtraction.run(uid(), caseId, kind, label, value, conf, evidence, position);
    });
    entry.findings.forEach(([severity, ruleId, title, detail, action, evidence]) => {
      insertFinding.run(uid(), caseId, severity, ruleId, title, detail, action, evidence, createdAt);
    });
    entry.actions.forEach(([kind, title, detail, autonomy], i) => {
      // Demonstrate a completed action in history for one seeded case.
      const done = index === 2 && i === 2;
      const payload = kind === 'emergency_call'
        ? { number: '999', tel: 'tel:999', script: 'Chest pain with sweating on an anticoagulant.' }
        : kind === 'hold_medication'
          ? { medication: index === 1 ? 'Amoxicillin' : 'Ibuprofen' }
          : {};
      insertAction.run(uid(), caseId, kind, title, detail, autonomy, done ? 'completed' : 'proposed',
        JSON.stringify(payload), createdAt, done ? createdAt : null);
    });
  });

  const admin = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@relay.health');
  db.prepare(
    'INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, NULL, ?, ?, ?, ?)',
  ).run(admin.id, 'seed.bootstrap', JSON.stringify({ cases: DEMO_CASES.length }), '127.0.0.1', now);
  db.prepare(
    'INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, NULL, ?, ?, ?, ?)',
  ).run(demo.id, 'case.injection_blocked', JSON.stringify({ pattern: 'ignore previous instructions', action: 'sanitized' }), '127.0.0.1', new Date(Date.now() - 86_400_000).toISOString());

  return db;
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const { DatabaseSync } = await import('node:sqlite');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { config } = await import('./config.js');
  if (process.argv.includes('--reset') && fs.existsSync(config.dbPath)) {
    fs.rmSync(config.dbPath, { force: true });
    fs.rmSync(`${config.dbPath}-wal`, { force: true });
    fs.rmSync(`${config.dbPath}-shm`, { force: true });
  }
  const database = new DatabaseSync(config.dbPath);
  database.exec('PRAGMA foreign_keys = ON;');
  const { seedDemoData } = await import('./seed.js');
  await seedDemoData(database);
  console.log('Seeded demo data at', path.basename(config.dbPath));
  database.close();
}
