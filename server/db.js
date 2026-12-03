import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { seedDemoData } from './seed.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient','caregiver','clinician','admin')),
  locale TEXT NOT NULL DEFAULT 'English',
  onboarded_at TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  jti TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  ip TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'text',
  language TEXT NOT NULL DEFAULT 'en',
  raw_input TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'analyzing',
  engine TEXT NOT NULL DEFAULT 'demo',
  model TEXT,
  latency_ms INTEGER,
  ai_intent TEXT,
  risk_level TEXT NOT NULL DEFAULT 'routine',
  decision_reason TEXT,
  escalated INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  patient_json TEXT,
  confidence REAL NOT NULL DEFAULT 0,
  needs_review INTEGER NOT NULL DEFAULT 0,
  injection_flags TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cases_user_created ON cases(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS extractions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 0.5,
  evidence TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_extractions_case ON extractions(case_id, position);

CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('critical','high','moderate','info')),
  rule_id TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  evidence TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_findings_case ON findings(case_id);

CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  autonomy INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','declined','completed')),
  payload TEXT,
  link TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_actions_case ON actions(case_id, created_at);

CREATE TABLE IF NOT EXISTS shares (
  token TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  case_id TEXT,
  event TEXT NOT NULL,
  meta TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit(created_at DESC);
`;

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

/** Maps a row to the JSON shape the client consumes. */
export function mapCase(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    channel: row.channel,
    language: row.language,
    rawInput: row.raw_input,
    status: row.status,
    engine: row.engine,
    model: row.model,
    latencyMs: row.latency_ms,
    aiIntent: row.ai_intent,
    riskLevel: row.risk_level,
    decisionReason: row.decision_reason,
    escalated: !!row.escalated,
    summary: row.summary,
    patient: row.patient_json ? JSON.parse(row.patient_json) : null,
    confidence: row.confidence,
    needsReview: !!row.needs_review,
    injectionFlags: row.injection_flags ? JSON.parse(row.injection_flags) : [],
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
