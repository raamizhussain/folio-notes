import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

const rawUrl =
  process.env.DATABASE_URL?.trim() ||
  process.env.TURSO_DATABASE_URL?.trim() ||
  'file:./data/folio.db';

const authToken =
  process.env.DATABASE_AUTH_TOKEN?.trim() ||
  process.env.TURSO_AUTH_TOKEN?.trim() ||
  undefined;

export const isLocalFileDb = rawUrl.startsWith('file:');

if (isLocalFileDb) {
  const filePath = rawUrl.slice('file:'.length);
  if (filePath && filePath !== ':memory:') {
    const resolved = path.resolve(process.cwd(), filePath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }
}

export const db = createClient({
  url: rawUrl,
  authToken: isLocalFileDb ? undefined : authToken,
});

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS pages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'file-text',
    color TEXT NOT NULL DEFAULT 'sage',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    page_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    is_pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS email_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL,
    blocked_until INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT 'sage',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (user_id, name)
  )`,
  `CREATE TABLE IF NOT EXISTS note_tags (
    note_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    PRIMARY KEY (note_id, tag_id),
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS note_versions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    note_id TEXT,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS note_unlocks (
    session_hash TEXT NOT NULL,
    note_id TEXT NOT NULL,
    unlocked_until TEXT NOT NULL,
    PRIMARY KEY (session_hash, note_id),
    FOREIGN KEY (session_hash) REFERENCES sessions(token_hash) ON DELETE CASCADE,
    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
  )`,
];

// Additive, non-destructive column migrations so existing live data is never lost
const COLUMN_MIGRATIONS = [
  ['users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'email_verified_at', 'TEXT'],
  ['users', 'vault_passkey_hash', 'TEXT'],
  ['sessions', 'id', 'TEXT'],
  ['sessions', 'device_label', "TEXT NOT NULL DEFAULT 'Unknown device'"],
  ['sessions', 'ip_hint', "TEXT NOT NULL DEFAULT ''"],
  ['sessions', 'last_seen_at', 'TEXT'],
  ['sessions', 'vault_unlocked_until', 'TEXT'],
  ['pages', 'deleted_at', 'TEXT'],
  ['notes', 'deleted_at', 'TEXT'],
  ['notes', 'is_hidden', 'INTEGER NOT NULL DEFAULT 0'],
  ['notes', 'password_hash', 'TEXT'],
];

const INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_id ON sessions(id)`,
  `CREATE INDEX IF NOT EXISTS idx_pages_user_id ON pages(user_id, sort_order, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_pages_deleted_at ON pages(user_id, deleted_at)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_user_updated ON notes(user_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_page_pinned_updated ON notes(page_id, is_pinned DESC, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_deleted_at ON notes(user_id, deleted_at)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_hidden ON notes(user_id, is_hidden)`,
  `CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, type)`,
  `CREATE INDEX IF NOT EXISTS idx_tags_user ON tags(user_id, name)`,
  `CREATE INDEX IF NOT EXISTS idx_note_tags_tag ON note_tags(tag_id)`,
  `CREATE INDEX IF NOT EXISTS idx_note_versions_note ON note_versions(note_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_attachments_user ON attachments(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_rate_limits_updated ON rate_limits(updated_at)`,
];

async function addColumnIfMissing(table, column, definition) {
  const info = await db.execute(`PRAGMA table_info(${table})`);
  const exists = info.rows.some((row) => String(row.name) === column);
  if (!exists) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

let initPromise = null;

async function initializeDatabase() {
  if (isLocalFileDb) {
    await db.execute('PRAGMA foreign_keys = ON');
    try {
      await db.execute('PRAGMA journal_mode = WAL');
    } catch {
      // Ignore if database does not support WAL (e.g. :memory:)
    }
  }

  for (const sql of SCHEMA_STATEMENTS) {
    await db.execute(sql);
  }

  for (const [table, column, definition] of COLUMN_MIGRATIONS) {
    await addColumnIfMissing(table, column, definition);
  }

  for (const sql of INDEX_STATEMENTS) {
    await db.execute(sql);
  }

  // Backfill public session IDs for any legacy sessions created before this migration
  const missingIds = await db.execute(
    "SELECT token_hash, created_at FROM sessions WHERE id IS NULL OR id = ''"
  );
  if (missingIds.rows.length > 0) {
    const { randomUUID } = await import('node:crypto');
    for (const row of missingIds.rows) {
      await db.execute({
        sql: 'UPDATE sessions SET id = ?, last_seen_at = COALESCE(last_seen_at, ?) WHERE token_hash = ?',
        args: [randomUUID(), String(row.created_at), String(row.token_hash)],
      });
    }
  }
}

export function ensureDbReady() {
  if (!initPromise) {
    initPromise = initializeDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export function getDbMode() {
  if (isLocalFileDb) return 'local-sqlite';
  if (rawUrl.startsWith('libsql://') || rawUrl.startsWith('https://')) {
    return 'cloud-libsql';
  }
  return 'custom';
}
