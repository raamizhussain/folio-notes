import { db } from './db.js';

// DB-backed sliding-window rate limiter & exponential login backoff.
// Persists across Render restarts/sleeps and safely fails open if the
// rate-limit table encounters a transient error so users never lose access.

function getClientIp(req) {
  return (
    req.ip ||
    req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown'
  );
}

async function pruneOldEntries(now) {
  // Opportunistic lightweight cleanup (runs ~2% of requests)
  if (Math.random() > 0.02) return;
  try {
    const cutoff = now - 24 * 60 * 60 * 1000;
    await db.execute({
      sql: 'DELETE FROM rate_limits WHERE updated_at < ? AND blocked_until < ?',
      args: [cutoff, now],
    });
  } catch {
    // Non-critical housekeeping
  }
}

export function createRateLimiter({
  prefix = 'rl',
  windowMs = 15 * 60 * 1000,
  max = 30,
  keyFn,
} = {}) {
  return async function rateLimit(req, res, next) {
    const now = Date.now();
    const rawKey = keyFn ? keyFn(req) : getClientIp(req);
    const key = `${prefix}:${String(rawKey).slice(0, 160)}`;

    try {
      void pruneOldEntries(now);

      const resDb = await db.execute({
        sql: 'SELECT count, window_start, blocked_until FROM rate_limits WHERE key = ? LIMIT 1',
        args: [key],
      });

      const row = resDb.rows[0];
      if (!row) {
        await db.execute({
          sql: `INSERT OR REPLACE INTO rate_limits (key, count, window_start, blocked_until, updated_at)
                VALUES (?, 1, ?, 0, ?)`,
          args: [key, now, now],
        });
        return next();
      }

      const blockedUntil = Number(row.blocked_until || 0);
      if (blockedUntil > now) {
        const retrySec = Math.max(1, Math.ceil((blockedUntil - now) / 1000));
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json({
          error: `Too many attempts. Please wait ${retrySec < 60 ? `${retrySec}s` : `${Math.ceil(retrySec / 60)}m`} and try again.`,
        });
      }

      const windowStart = Number(row.window_start || 0);
      const count = Number(row.count || 0);

      if (now - windowStart > windowMs) {
        await db.execute({
          sql: `UPDATE rate_limits SET count = 1, window_start = ?, blocked_until = 0, updated_at = ?
                WHERE key = ?`,
          args: [now, now, key],
        });
        return next();
      }

      if (count >= max) {
        const retryMs = Math.max(1000, windowStart + windowMs - now);
        const retrySec = Math.ceil(retryMs / 1000);
        await db.execute({
          sql: 'UPDATE rate_limits SET blocked_until = ?, updated_at = ? WHERE key = ?',
          args: [now + retryMs, now, key],
        });
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json({
          error: 'Too many attempts. Please wait a moment and try again.',
        });
      }

      await db.execute({
        sql: 'UPDATE rate_limits SET count = ?, updated_at = ? WHERE key = ?',
        args: [count + 1, now, key],
      });
      return next();
    } catch (err) {
      // Fail open so transient DB rate-limit errors never block legitimate users
      console.error('Rate limiter warning:', err?.message || err);
      return next();
    }
  };
}

// Per-email exponential backoff for failed logins (resets automatically on success)
export async function checkLoginBackoff(email) {
  const key = `login-fail:${String(email).toLowerCase().slice(0, 160)}`;
  const now = Date.now();
  try {
    const res = await db.execute({
      sql: 'SELECT blocked_until FROM rate_limits WHERE key = ? LIMIT 1',
      args: [key],
    });
    const blockedUntil = Number(res.rows[0]?.blocked_until || 0);
    if (blockedUntil > now) {
      return Math.ceil((blockedUntil - now) / 1000);
    }
    return 0;
  } catch {
    return 0;
  }
}

export async function recordLoginFailure(email) {
  const key = `login-fail:${String(email).toLowerCase().slice(0, 160)}`;
  const now = Date.now();
  const windowMs = 30 * 60 * 1000;
  try {
    const res = await db.execute({
      sql: 'SELECT count, window_start FROM rate_limits WHERE key = ? LIMIT 1',
      args: [key],
    });
    const row = res.rows[0];
    const prevCount =
      row && now - Number(row.window_start || 0) <= windowMs
        ? Number(row.count || 0)
        : 0;
    const nextCount = prevCount + 1;
    const windowStart =
      row && now - Number(row.window_start || 0) <= windowMs
        ? Number(row.window_start)
        : now;

    // Gentle exponential cooldown after 5 consecutive failures (caps at 15 min)
    let blockedUntil = 0;
    if (nextCount >= 5) {
      const cooldownMs = Math.min(
        15 * 60 * 1000,
        15_000 * 2 ** (nextCount - 5)
      );
      blockedUntil = now + cooldownMs;
    }

    await db.execute({
      sql: `INSERT OR REPLACE INTO rate_limits (key, count, window_start, blocked_until, updated_at)
            VALUES (?, ?, ?, ?, ?)`,
      args: [key, nextCount, windowStart, blockedUntil, now],
    });
  } catch {
    // Non-fatal
  }
}

export async function clearLoginFailures(email) {
  const key = `login-fail:${String(email).toLowerCase().slice(0, 160)}`;
  try {
    await db.execute({
      sql: 'DELETE FROM rate_limits WHERE key = ?',
      args: [key],
    });
  } catch {
    // Non-fatal
  }
}
