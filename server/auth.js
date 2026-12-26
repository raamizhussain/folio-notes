import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';

const scryptAsync = promisify(crypto.scrypt);

export const SESSION_COOKIE_NAME = 'folio_session';
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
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

export async function cleanupExpiredSessions() {
  const nowIso = new Date().toISOString();
  try {
    await db.execute({
      sql: 'DELETE FROM sessions WHERE expires_at <= ?',
      args: [nowIso],
    });
  } catch {
    // Non-critical housekeeping
  }
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS).toISOString();

  await db.execute({
    sql: 'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    args: [tokenHash, userId, expiresAt, now.toISOString()],
  });

  return { token, expiresAt };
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
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  };
}

export async function getSessionFromRequest(req) {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (!token || typeof token !== 'string' || token.length < 20) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const result = await db.execute({
    sql: `SELECT s.expires_at, u.id, u.name, u.email, u.created_at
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

  return {
    token,
    user: serializeUser(row),
  };
}

export async function requireAuth(req, res, next) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }
    req.user = session.user;
    req.sessionToken = session.token;
    return next();
  } catch (err) {
    return next(err);
  }
}
