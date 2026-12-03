import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { seedDemoData } from './seed.js';
import { SCHEMA } from '../shared/schema.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

export function initDb() {
  db.exec(SCHEMA);
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (count === 0) return seedDemoData(db);
  return Promise.resolve();
}

export function recordAudit({ userId = null, caseId = null, event, meta = null, ip = null }) {
  db.prepare(
    'INSERT INTO audit (user_id, case_id, event, meta, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(
    userId,
    caseId,
    event,
    meta ? JSON.stringify(meta).slice(0, 2000) : null,
    ip,
    new Date().toISOString(),
  );
}
