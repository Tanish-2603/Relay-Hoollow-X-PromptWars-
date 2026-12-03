/**
 * D1 layer for the Worker deployment. Same schema as the Node prototype, with
 * async queries and Web Crypto ids.
 */
export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

export { SCHEMA, SCHEMA_STATEMENTS } from '../shared/schema.js';

export async function all(db, sql, ...args) {
  const result = await db.prepare(sql).bind(...args).all();
  return result.results ?? [];
}

export async function one(db, sql, ...args) {
  return db.prepare(sql).bind(...args).first();
}

export async function run(db, sql, ...args) {
  return db.prepare(sql).bind(...args).run();
}

export async function recordAudit(env, { userId = null, caseId = null, event, meta = null, ip = null }) {
  try {
    await run(
      env.DB,
      'INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      userId,
      caseId,
      event,
      meta ? JSON.stringify(meta).slice(0, 2000) : null,
      ip,
      nowIso(),
    );
  } catch {
    /* auditing must never break the request */
  }
}
