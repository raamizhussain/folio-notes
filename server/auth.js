import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';

const scryptAsync = promisify(crypto.scrypt);

export const SESSION_COOKIE_NAME = 'folio_session';
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const VAULT_UNLOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const NOTE_UNLOCK_DURATION_MS = 30 * 60 * 1000; // 30 minutes
const SCRYPT_KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, SCRYPT_KEY_LENGTH);
  return `scrypt$${salt}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  const expected = Buffer.from(hashHex, 'hex');
  const actual = Buffer.from(await scryptAsync(password, salt, expected.length));
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseDeviceLabel(userAgent = '') {
  const ua = String(userAgent);
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`;
}

export function getIpHint(req) {
  const raw =
    req?.headers?.['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    req?.ip ||
    req?.socket?.remoteAddress ||
    '';
  if (!raw) return '';
  if (raw.includes(':')) {
    return raw.split(':').slice(0, 3).join(':') + '…';
  }
  const parts = raw.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.*`;
  }
  return raw.slice(0, 20);
}

export async function cleanupExpiredSessions() {
  const nowIso = new Date().toISOString();
  try {
    await db.execute({
      sql: 'DELETE FROM sessions WHERE expires_at <= ?',
      args: [nowIso],
    });
    await db.execute({
      sql: 'DELETE FROM note_unlocks WHERE unlocked_until <= ?',
      args: [nowIso],
    });
    await db.execute({
      sql: 'DELETE FROM email_tokens WHERE expires_at <= ? OR used_at IS NOT NULL',
      args: [nowIso],
    });
  } catch {
    // Non-critical housekeeping
  }
}

export async function createSession(userId, req = null) {
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS).toISOString();
  const deviceLabel = parseDeviceLabel(req?.headers?.['user-agent'] || '');
  const ipHint = getIpHint(req);

  await db.execute({
    sql: `INSERT INTO sessions (id, token_hash, user_id, expires_at, created_at, last_seen_at, device_label, ip_hint)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [id, tokenHash, userId, expiresAt, nowIso, nowIso, deviceLabel, ipHint],
  });

  return { id, token, expiresAt };
}

export async function deleteSession(token) {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  await db.execute({
    sql: 'DELETE FROM sessions WHERE token_hash = ?',
    args: [tokenHash],
  });
}

export async function deleteOtherSessions(userId, keepToken) {
  const keepHash = keepToken ? hashSessionToken(keepToken) : '';
  await db.execute({
    sql: 'DELETE FROM sessions WHERE user_id = ? AND token_hash != ?',
    args: [userId, keepHash],
  });
}

export async function createEmailToken(userId, type, ttlMs) {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

  // Invalidate previous unused tokens of the same type for cleanliness
  await db.execute({
    sql: 'DELETE FROM email_tokens WHERE user_id = ? AND type = ? AND used_at IS NULL',
    args: [userId, type],
  });

  await db.execute({
    sql: `INSERT INTO email_tokens (id, user_id, token_hash, type, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [crypto.randomUUID(), userId, tokenHash, type, expiresAt, now.toISOString()],
  });

  return { rawToken, expiresAt };
}

export async function consumeEmailToken(rawToken, type) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 20) {
    return null;
  }
  const tokenHash = hashSessionToken(rawToken);
  const result = await db.execute({
    sql: `SELECT id, user_id, expires_at, used_at
          FROM email_tokens
          WHERE token_hash = ? AND type = ?
          LIMIT 1`,
    args: [tokenHash, type],
  });
  const row = result.rows[0];
  if (!row) return null;
  if (row.used_at) return null;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) return null;

  await db.execute({
    sql: 'UPDATE email_tokens SET used_at = ? WHERE id = ?',
    args: [new Date().toISOString(), String(row.id)],
  });

  return { userId: String(row.user_id) };
}

function getCookieOptions(req) {
  const isProd = process.env.NODE_ENV === 'production';
  const forwardedProto = req?.headers?.['x-forwarded-proto']
    ?.toString()
    .split(',')[0]
    ?.trim();
  const isHttps = Boolean(req?.secure || forwardedProto === 'https');
  const secure =
    process.env.COOKIE_SECURE === 'true'
      ? true
      : process.env.COOKIE_SECURE === 'false'
        ? false
        : isProd && isHttps;

  return {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  };
}

export function setSessionCookie(req, res, token, expiresAt) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...getCookieOptions(req),
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(req, res) {
  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions(req));
}

export function serializeUser(row) {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    emailVerified: Boolean(row.email_verified),
    hasVaultPasskey: Boolean(row.vault_passkey_hash),
    createdAt: String(row.created_at),
  };
}

export async function getSessionFromRequest(req) {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (!token || typeof token !== 'string' || token.length < 20) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const result = await db.execute({
    sql: `SELECT s.id AS session_id, s.expires_at, s.last_seen_at, s.vault_unlocked_until,
                 u.id, u.name, u.email, u.email_verified, u.vault_passkey_hash, u.created_at
          FROM sessions s
          INNER JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ?
          LIMIT 1`,
    args: [tokenHash],
  });

  const row = result.rows[0];
  if (!row) return null;

  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    await db.execute({
      sql: 'DELETE FROM sessions WHERE token_hash = ?',
      args: [tokenHash],
    });
    return null;
  }

  // Update last_seen_at at most every 5 minutes to keep DB writes light
  const lastSeenMs = row.last_seen_at ? new Date(String(row.last_seen_at)).getTime() : 0;
  if (Date.now() - lastSeenMs > 5 * 60 * 1000) {
    void db.execute({
      sql: 'UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?',
      args: [new Date().toISOString(), tokenHash],
    }).catch(() => {});
  }

  const vaultUnlockedUntil = row.vault_unlocked_until
    ? String(row.vault_unlocked_until)
    : null;
  const isVaultUnlocked = Boolean(
    vaultUnlockedUntil && new Date(vaultUnlockedUntil).getTime() > Date.now()
  );

  return {
    token,
    tokenHash,
    sessionId: String(row.session_id || ''),
    vaultUnlocked: isVaultUnlocked,
    vaultUnlockedUntil: isVaultUnlocked ? vaultUnlockedUntil : null,
    user: serializeUser(row),
  };
}

export async function isNoteUnlockedForSession(sessionHash, noteId) {
  const res = await db.execute({
    sql: `SELECT unlocked_until FROM note_unlocks
          WHERE session_hash = ? AND note_id = ?
          LIMIT 1`,
    args: [sessionHash, noteId],
  });
  const row = res.rows[0];
  if (!row) return false;
  return new Date(String(row.unlocked_until)).getTime() > Date.now();
}

export async function getUnlockedNoteIdsForSession(sessionHash) {
  const nowIso = new Date().toISOString();
  const res = await db.execute({
    sql: 'SELECT note_id FROM note_unlocks WHERE session_hash = ? AND unlocked_until > ?',
    args: [sessionHash, nowIso],
  });
  return new Set(res.rows.map((r) => String(r.note_id)));
}

export async function requireAuth(req, res, next) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }
    req.user = session.user;
    req.sessionToken = session.token;
    req.sessionHash = session.tokenHash;
    req.sessionId = session.sessionId;
    req.vaultUnlocked = session.vaultUnlocked;
    req.vaultUnlockedUntil = session.vaultUnlockedUntil;
    return next();
  } catch (err) {
    return next(err);
  }
}
