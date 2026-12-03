import { SCHEMA, one } from './db.js';
import { seedWorker } from './seed.js';

let readyPromise = null;

/**
 * Schema + seed on first use, memoised per isolate. D1 DDL is idempotent and the
 * seed uses deterministic ids, so a racing cold start is harmless.
 */
export function ensureSchema(env) {
  if (!readyPromise) {
    readyPromise = (async () => {
      try {
        await one(env.DB, 'SELECT COUNT(*) AS n FROM users');
      } catch {
        // D1's exec splits on newlines, so feed it one statement at a time.
        const statements = SCHEMA.split(';')
          .map((sql) => sql.trim())
          .filter(Boolean)
          .map((sql) => env.DB.prepare(sql));
        for (let i = 0; i < statements.length; i += 50) {
          await env.DB.batch(statements.slice(i, i + 50));
        }
      }
      const row = await one(env.DB, 'SELECT COUNT(*) AS n FROM users');
      if (!row || !row.n) {
        await seedWorker(env);
      }
    })().catch((error) => {
      readyPromise = null;
      throw error;
    });
  }
  return readyPromise;
}
