import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import {
  cleanupExpiredSessions,
  clearSessionCookie,
  consumeEmailToken,
  createEmailToken,
  createSession,
  deleteOtherSessions,
  deleteSession,
  getSessionFromRequest,
  hashPassword,
  requireAuth,
  serializeUser,
  setSessionCookie,
  VAULT_UNLOCK_DURATION_MS,
  verifyPassword,
} from '../auth.js';
import {
  getAppUrl,
  isEmailConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from '../email.js';
import {
  checkLoginBackoff,
  clearLoginFailures,
  createRateLimiter,
  recordLoginFailure,
} from '../rateLimit.js';
import { seedStarterWorkspace } from '../seed.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  formatZodError,
  isValidUuid,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  vaultSetupSchema,
  vaultUnlockSchema,
  verifyEmailSchema,
} from '../validation.js';

const router = Router();

const authLimiter = createRateLimiter({
  prefix: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 35,
});

const emailActionLimiter = createRateLimiter({
  prefix: 'email',
  windowMs: 15 * 60 * 1000,
  max: 10,
});

const vaultLimiter = createRateLimiter({
  prefix: 'vault',
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyFn: (req) => req.user?.id || req.ip || 'unknown',
});

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1h

router.get('/me', async (req, res, next) => {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return res.json({
        user: null,
        emailConfigured: isEmailConfigured(),
      });
    }
    return res.json({
      user: session.user,
      sessionId: session.sessionId,
      vaultUnlocked: session.vaultUnlocked,
      vaultUnlockedUntil: session.vaultUnlockedUntil,
      emailConfigured: isEmailConfigured(),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { name, email, password } = parsed.data;

    const existing = await db.execute({
      sql: 'SELECT id FROM users WHERE email = ? LIMIT 1',
      args: [email],
    });
    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: 'An account with this email already exists. Try signing in.',
      });
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    const createdAt = new Date().toISOString();

    await db.execute({
      sql: `INSERT INTO users (id, name, email, password_hash, email_verified, created_at)
            VALUES (?, ?, ?, ?, 0, ?)`,
      args: [userId, name, email, passwordHash, createdAt],
    });

    await seedStarterWorkspace(userId);
    void cleanupExpiredSessions();

    // Send verification email in background (non-blocking)
    let verificationSent = false;
    try {
      const { rawToken } = await createEmailToken(
        userId,
        'verify_email',
        VERIFY_TOKEN_TTL_MS
      );
      const verifyUrl = `${getAppUrl(req)}/?verify=${encodeURIComponent(rawToken)}`;
      const emailRes = await sendVerificationEmail({ to: email, name, verifyUrl });
      verificationSent = emailRes.delivered;
    } catch (emailErr) {
      console.error('Verification email error on register:', emailErr?.message || emailErr);
    }

    const { id: sessionId, token, expiresAt } = await createSession(userId, req);
    setSessionCookie(req, res, token, expiresAt);

    return res.status(201).json({
      user: {
        id: userId,
        name,
        email,
        emailVerified: false,
        hasVaultPasskey: false,
        createdAt,
      },
      sessionId,
      vaultUnlocked: false,
      emailConfigured: isEmailConfigured(),
      verificationSent,
    });
  } catch (err) {
    if (
      String(err?.message || '').includes('UNIQUE constraint') ||
      err?.code === 'SQLITE_CONSTRAINT_UNIQUE'
    ) {
      return res.status(409).json({
        error: 'An account with this email already exists. Try signing in.',
      });
    }
    return next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { email, password } = parsed.data;

    // Gentle per-email exponential backoff after repeated failed attempts
    const retryAfterSec = await checkLoginBackoff(email);
    if (retryAfterSec > 0) {
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Too many failed sign-in attempts for this account. Please wait ${retryAfterSec < 60 ? `${retryAfterSec}s` : `${Math.ceil(retryAfterSec / 60)}m`} and try again.`,
      });
    }

    const result = await db.execute({
      sql: `SELECT id, name, email, password_hash, email_verified, vault_passkey_hash, created_at
            FROM users WHERE email = ? LIMIT 1`,
      args: [email],
    });

    const userRow = result.rows[0];
    if (!userRow) {
      await verifyPassword(
        password,
        'scrypt$00000000000000000000000000000000$' + '00'.repeat(64)
      );
      await recordLoginFailure(email);
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const valid = await verifyPassword(password, String(userRow.password_hash));
    if (!valid) {
      await recordLoginFailure(email);
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    await clearLoginFailures(email);
    void cleanupExpiredSessions();

    const { id: sessionId, token, expiresAt } = await createSession(
      String(userRow.id),
      req
    );
    setSessionCookie(req, res, token, expiresAt);

    return res.json({
      user: serializeUser(userRow),
      sessionId,
      vaultUnlocked: false,
      emailConfigured: isEmailConfigured(),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const session = await getSessionFromRequest(req);
    if (session) {
      await deleteSession(session.token);
    }
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ─── Email Verification ───────────────────────────────────────────────────────

router.post('/send-verification', requireAuth, emailActionLimiter, async (req, res, next) => {
  try {
    if (req.user.emailVerified) {
      return res.json({ ok: true, alreadyVerified: true });
    }
    const { rawToken } = await createEmailToken(
      req.user.id,
      'verify_email',
      VERIFY_TOKEN_TTL_MS
    );
    const verifyUrl = `${getAppUrl(req)}/?verify=${encodeURIComponent(rawToken)}`;
    const result = await sendVerificationEmail({
      to: req.user.email,
      name: req.user.name,
      verifyUrl,
    });
    return res.json({
      ok: true,
      delivered: result.delivered,
      emailConfigured: isEmailConfigured(),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/verify-email', emailActionLimiter, async (req, res, next) => {
  try {
    const parsed = verifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const consumed = await consumeEmailToken(parsed.data.token, 'verify_email');
    if (!consumed) {
      return res.status(400).json({
        error: 'This verification link is invalid or has expired. Request a new one from your account.',
      });
    }

    const now = new Date().toISOString();
    await db.execute({
      sql: 'UPDATE users SET email_verified = 1, email_verified_at = ? WHERE id = ?',
      args: [now, consumed.userId],
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ─── Forgot & Reset Password ──────────────────────────────────────────────────

router.post('/forgot-password', emailActionLimiter, async (req, res, next) => {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { email } = parsed.data;
    const result = await db.execute({
      sql: 'SELECT id, name, email FROM users WHERE email = ? LIMIT 1',
      args: [email],
    });

    const userRow = result.rows[0];
    if (userRow) {
      try {
        const { rawToken } = await createEmailToken(
          String(userRow.id),
          'reset_password',
          RESET_TOKEN_TTL_MS
        );
        const resetUrl = `${getAppUrl(req)}/?reset=${encodeURIComponent(rawToken)}`;
        await sendPasswordResetEmail({
          to: String(userRow.email),
          name: String(userRow.name),
          resetUrl,
        });
      } catch (emailErr) {
        console.error('Reset email error:', emailErr?.message || emailErr);
      }
    }

    // Always return generic success to prevent email enumeration
    return res.json({
      ok: true,
      emailConfigured: isEmailConfigured(),
      message: isEmailConfigured()
        ? 'If an account exists for that email, a password reset link has been sent.'
        : 'Password reset link generated (email delivery is not configured yet on this server — add RESEND_API_KEY in Render).',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const consumed = await consumeEmailToken(parsed.data.token, 'reset_password');
    if (!consumed) {
      return res.status(400).json({
        error: 'This reset link is invalid or has expired. Please request a new one.',
      });
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await db.batch(
      [
        {
          sql: 'UPDATE users SET password_hash = ?, email_verified = 1, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?',
          args: [newHash, new Date().toISOString(), consumed.userId],
        },
        {
          sql: 'DELETE FROM sessions WHERE user_id = ?',
          args: [consumed.userId],
        },
      ],
      'write'
    );

    const userRes = await db.execute({
      sql: 'SELECT email FROM users WHERE id = ? LIMIT 1',
      args: [consumed.userId],
    });
    if (userRes.rows[0]?.email) {
      await clearLoginFailures(String(userRes.rows[0].email));
    }

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ─── Profile & Password ───────────────────────────────────────────────────────

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    await db.execute({
      sql: 'UPDATE users SET name = ? WHERE id = ?',
      args: [parsed.data.name, req.user.id],
    });

    return res.json({
      user: { ...req.user, name: parsed.data.name },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/password', requireAuth, authLimiter, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const result = await db.execute({
      sql: 'SELECT password_hash FROM users WHERE id = ? LIMIT 1',
      args: [req.user.id],
    });
    const row = result.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const valid = await verifyPassword(
      parsed.data.currentPassword,
      String(row.password_hash)
    );
    if (!valid) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await db.execute({
      sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
      args: [newHash, req.user.id],
    });

    await deleteOtherSessions(req.user.id, req.sessionToken);

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ─── Active Sessions ──────────────────────────────────────────────────────────

router.get('/sessions', requireAuth, async (req, res, next) => {
  try {
    const nowIso = new Date().toISOString();
    const result = await db.execute({
      sql: `SELECT id, token_hash, device_label, ip_hint, created_at, last_seen_at, expires_at
            FROM sessions
            WHERE user_id = ? AND expires_at > ?
            ORDER BY COALESCE(last_seen_at, created_at) DESC`,
      args: [req.user.id, nowIso],
    });

    return res.json({
      sessions: result.rows.map((r) => ({
        id: String(r.id),
        deviceLabel: String(r.device_label || 'Unknown device'),
        ipHint: String(r.ip_hint || ''),
        createdAt: String(r.created_at),
        lastSeenAt: String(r.last_seen_at || r.created_at),
        expiresAt: String(r.expires_at),
        isCurrent: String(r.token_hash) === req.sessionHash,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/sessions/revoke-others', requireAuth, async (req, res, next) => {
  try {
    await deleteOtherSessions(req.user.id, req.sessionToken);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    const sid = req.params.id;
    if (!isValidUuid(sid)) {
      return res.status(400).json({ error: 'Invalid session ID.' });
    }

    const resDb = await db.execute({
      sql: 'DELETE FROM sessions WHERE id = ? AND user_id = ?',
      args: [sid, req.user.id],
    });

    if (resDb.rowsAffected === 0) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    if (sid === req.sessionId) {
      clearSessionCookie(req, res);
    }

    return res.json({ ok: true, revokedCurrent: sid === req.sessionId });
  } catch (err) {
    return next(err);
  }
});

// ─── Hidden Notes Vault (Passkey) ─────────────────────────────────────────────

router.get('/vault/status', requireAuth, async (req, res) => {
  return res.json({
    hasPasskey: req.user.hasVaultPasskey,
    unlocked: req.vaultUnlocked,
    unlockedUntil: req.vaultUnlockedUntil,
  });
});

router.post('/vault/setup', requireAuth, vaultLimiter, async (req, res, next) => {
  try {
    const parsed = vaultSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const userRes = await db.execute({
      sql: 'SELECT vault_passkey_hash FROM users WHERE id = ? LIMIT 1',
      args: [req.user.id],
    });
    const existingHash = userRes.rows[0]?.vault_passkey_hash;

    if (existingHash) {
      if (!parsed.data.currentPasskey) {
        return res.status(400).json({ error: 'Please enter your current passkey.' });
      }
      const valid = await verifyPassword(
        parsed.data.currentPasskey,
        String(existingHash)
      );
      if (!valid) {
        return res.status(400).json({ error: 'Current passkey is incorrect.' });
      }
    }

    const newHash = await hashPassword(parsed.data.passkey);
    const unlockedUntil = new Date(Date.now() + VAULT_UNLOCK_DURATION_MS).toISOString();

    await db.batch(
      [
        {
          sql: 'UPDATE users SET vault_passkey_hash = ? WHERE id = ?',
          args: [newHash, req.user.id],
        },
        {
          sql: 'UPDATE sessions SET vault_unlocked_until = ? WHERE token_hash = ?',
          args: [unlockedUntil, req.sessionHash],
        },
      ],
      'write'
    );

    return res.json({
      ok: true,
      hasPasskey: true,
      unlocked: true,
      unlockedUntil,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/vault/unlock', requireAuth, vaultLimiter, async (req, res, next) => {
  try {
    const parsed = vaultUnlockSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const userRes = await db.execute({
      sql: 'SELECT vault_passkey_hash FROM users WHERE id = ? LIMIT 1',
      args: [req.user.id],
    });
    const hash = userRes.rows[0]?.vault_passkey_hash;
    if (!hash) {
      return res.status(400).json({ error: 'No vault passkey set yet.' });
    }

    const valid = await verifyPassword(parsed.data.passkey, String(hash));
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect vault passkey.' });
    }

    const unlockedUntil = new Date(Date.now() + VAULT_UNLOCK_DURATION_MS).toISOString();
    await db.execute({
      sql: 'UPDATE sessions SET vault_unlocked_until = ? WHERE token_hash = ?',
      args: [unlockedUntil, req.sessionHash],
    });

    return res.json({
      ok: true,
      unlocked: true,
      unlockedUntil,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/vault/lock', requireAuth, async (req, res, next) => {
  try {
    await db.execute({
      sql: 'UPDATE sessions SET vault_unlocked_until = NULL WHERE token_hash = ?',
      args: [req.sessionHash],
    });
    return res.json({ ok: true, unlocked: false });
  } catch (err) {
    return next(err);
  }
});

// ─── Export & Delete Account ──────────────────────────────────────────────────

router.get('/export', requireAuth, async (req, res, next) => {
  try {
    const includeHidden = req.query.includeHidden === 'true' && req.vaultUnlocked;

    const [pagesRes, notesRes, tagsRes, noteTagsRes] = await Promise.all([
      db.execute({
        sql: `SELECT id, title, icon, color, sort_order, created_at, updated_at
              FROM pages
              WHERE user_id = ? AND deleted_at IS NULL
              ORDER BY sort_order ASC, created_at ASC`,
        args: [req.user.id],
      }),
      db.execute({
        sql: `SELECT id, page_id, title, content, is_pinned, is_hidden, password_hash, created_at, updated_at
              FROM notes
              WHERE user_id = ? AND deleted_at IS NULL
              ${includeHidden ? '' : 'AND is_hidden = 0'}
              ORDER BY is_pinned DESC, updated_at DESC`,
        args: [req.user.id],
      }),
      db.execute({
        sql: 'SELECT id, name, color FROM tags WHERE user_id = ?',
        args: [req.user.id],
      }),
      db.execute({
        sql: `SELECT nt.note_id, t.name
              FROM note_tags nt
              INNER JOIN tags t ON t.id = nt.tag_id
              WHERE t.user_id = ?`,
        args: [req.user.id],
      }),
    ]);

    const tagsByNote = new Map();
    for (const row of noteTagsRes.rows) {
      const nid = String(row.note_id);
      const list = tagsByNote.get(nid) || [];
      list.push(String(row.name));
      tagsByNote.set(nid, list);
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Folio',
      version: 2,
      user: { name: req.user.name, email: req.user.email },
      pages: pagesRes.rows.map((p) => ({
        id: String(p.id),
        title: String(p.title),
        icon: String(p.icon),
        color: String(p.color),
        sortOrder: Number(p.sort_order),
        createdAt: String(p.created_at),
        updatedAt: String(p.updated_at),
      })),
      tags: tagsRes.rows.map((t) => ({
        id: String(t.id),
        name: String(t.name),
        color: String(t.color),
      })),
      notes: notesRes.rows
        .filter((n) => !n.password_hash) // Never leak password-locked note content in bulk export
        .map((n) => ({
          id: String(n.id),
          pageId: String(n.page_id),
          title: String(n.title),
          content: String(n.content),
          isPinned: Boolean(n.is_pinned),
          isHidden: Boolean(n.is_hidden),
          tags: tagsByNote.get(String(n.id)) || [],
          createdAt: String(n.created_at),
          updatedAt: String(n.updated_at),
        })),
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="folio-backup-${dateStamp}.json"`
    );
    return res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    return next(err);
  }
});

router.delete('/me', requireAuth, authLimiter, async (req, res, next) => {
  try {
    const parsed = deleteAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const result = await db.execute({
      sql: 'SELECT password_hash FROM users WHERE id = ? LIMIT 1',
      args: [req.user.id],
    });
    const row = result.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const valid = await verifyPassword(
      parsed.data.password,
      String(row.password_hash)
    );
    if (!valid) {
      return res.status(400).json({ error: 'Incorrect password.' });
    }

    await db.batch(
      [
        { sql: 'DELETE FROM attachments WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM note_versions WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM email_tokens WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM tags WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM notes WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM pages WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM sessions WHERE user_id = ?', args: [req.user.id] },
        { sql: 'DELETE FROM users WHERE id = ?', args: [req.user.id] },
      ],
      'write'
    );

    clearSessionCookie(req, res);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
