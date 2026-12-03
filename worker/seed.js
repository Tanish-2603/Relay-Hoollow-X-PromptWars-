import { DEMO_CASES } from '../shared/demo-cases.js';
import { hashPassword } from './auth.js';

/**
 * Idempotent demo seed for D1. Fixed ids + INSERT OR IGNORE mean two cold
 * isolates racing on first boot cannot duplicate the dataset.
 */
export async function seedWorker(env) {
  const now = new Date().toISOString();
  const demoHash = await hashPassword('RelayDemo!2026');
  const adminHash = await hashPassword('RelayAdmin!2026');
  const clinicianHash = await hashPassword('RelayClinic!2026');

  const users = [
    ['demo-user-0001', 'demo@relay.health', 'Amara Osei', demoHash, 'caregiver', 'English'],
    ['admin-user-0001', 'admin@relay.health', 'Relay Ops', adminHash, 'admin', 'English'],
    ['clinician-user-0001', 'clinician@relay.health', 'Dr. Idris Khan', clinicianHash, 'clinician', 'English'],
  ];

  const stmts = [];
  for (const [id, email, name, hash, role, locale] of users) {
    stmts.push(
      env.DB.prepare(
        'INSERT OR IGNORE INTO users (id, email, name, password_hash, role, locale, onboarded_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(id, email, name, hash, role, locale, now, now),
    );
  }

  const offsets = [5, 3, 2, 0];
  DEMO_CASES.forEach((entry, index) => {
    const caseId = `demo-case-${String(index + 1).padStart(4, '0')}`;
    const createdAt = new Date(Date.now() - offsets[index] * 86_400_000 - (index + 1) * 3_600_000).toISOString();
    const age = [78, 4, 68, 41][index];
    stmts.push(
      env.DB.prepare(`
        INSERT OR IGNORE INTO cases (id, user_id, title, channel, language, raw_input, status, engine, model,
          latency_ms, ai_intent, risk_level, decision_reason, escalated, summary, patient_json,
          confidence, needs_review, injection_flags, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'ready', 'demo', 'relay-extractor-v2', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        caseId,
        'demo-user-0001',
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
        JSON.stringify({ age, sex: index <= 1 ? 'female' : 'unknown', pregnancy: null }),
        entry.confidence,
        index === 2 ? 1 : 0,
        '[]',
        createdAt,
        createdAt,
      ),
    );

    entry.extractions.forEach(([kind, label, value, conf, evidence], position) => {
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO extractions (id, case_id, kind, label, value, confidence, evidence, verified, note, position)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, NULL, ?)`,
        ).bind(`${caseId}-e${position}`, caseId, kind, label, value, conf, evidence, position),
      );
    });

    entry.findings.forEach(([severity, ruleId, title, detail, action, evidence], i) => {
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO findings (id, case_id, severity, rule_id, title, detail, recommended_action, evidence, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(`${caseId}-f${i}`, caseId, severity, ruleId, title, detail, action, evidence, createdAt),
      );
    });

    entry.actions.forEach(([kind, title, detail, autonomy], i) => {
      const done = index === 2 && i === 2;
      const payload = kind === 'emergency_call'
        ? { number: '999', tel: 'tel:999', script: '' }
        : kind === 'hold_medication'
          ? { medication: index === 1 ? 'Amoxicillin' : 'Ibuprofen' }
          : {};
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO actions (id, case_id, kind, title, detail, autonomy, status, payload, link, created_at, resolved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        ).bind(
          `${caseId}-a${i}`,
          caseId,
          kind,
          title,
          detail,
          autonomy,
          done ? 'completed' : 'proposed',
          JSON.stringify(payload),
          createdAt,
          done ? createdAt : null,
        ),
      );
    });
  });

  stmts.push(
    env.DB.prepare('INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, NULL, ?, ?, ?, ?)')
      .bind('admin-user-0001', 'seed.bootstrap', JSON.stringify({ cases: DEMO_CASES.length }), '127.0.0.1', now),
  );

  for (let i = 0; i < stmts.length; i += 50) {
    await env.DB.batch(stmts.slice(i, i + 50));
  }
}

