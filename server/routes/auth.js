import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import {
  cleanupExpiredSessions,
  clearSessionCookie,
  createSession,
  deleteOtherSessions,
  deleteSession,
  getSessionFromRequest,
  hashPassword,
  requireAuth,
  serializeUser,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';
import { createRateLimiter } from '../rateLimit.js';
import { seedStarterWorkspace } from '../seed.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  formatZodError,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validation.js';

const router = Router();

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });

router.get('/me', async (req, res, next) => {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return res.json({ user: null });
    }
    return res.json({ user: session.user });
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
      sql: 'INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [userId, name, email, passwordHash, createdAt],
    });

    // Seed welcoming starter pages and notes for new accounts
    await seedStarterWorkspace(userId);
    void cleanupExpiredSessions();

    const { token, expiresAt } = await createSession(userId);
    setSessionCookie(req, res, token, expiresAt);

    return res.status(201).json({
      user: { id: userId, name, email, createdAt },
    });
  } catch (err) {
    // Handle concurrent duplicate registration race cleanly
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
    const result = await db.execute({
      sql: 'SELECT id, name, email, password_hash, created_at FROM users WHERE email = ? LIMIT 1',
      args: [email],
    });

    const userRow = result.rows[0];
    if (!userRow) {
      // Spend comparable time checking a dummy hash to reduce timing side-channels
      await verifyPassword(password, 'scrypt$00000000000000000000000000000000$' + '00'.repeat(64));
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const valid = await verifyPassword(password, String(userRow.password_hash));
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    void cleanupExpiredSessions();

    const { token, expiresAt } = await createSession(String(userRow.id));
    setSessionCookie(req, res, token, expiresAt);

    return res.json({ user: serializeUser(userRow) });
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

    // Sign out other devices for security
    await deleteOtherSessions(req.user.id, req.sessionToken);

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/export', requireAuth, async (req, res, next) => {
  try {
    const [pagesRes, notesRes] = await Promise.all([
      db.execute({
        sql: `SELECT id, title, icon, color, sort_order, created_at, updated_at
              FROM pages
              WHERE user_id = ?
              ORDER BY sort_order ASC, created_at ASC`,
        args: [req.user.id],
      }),
      db.execute({
        sql: `SELECT id, page_id, title, content, is_pinned, created_at, updated_at
              FROM notes
              WHERE user_id = ?
              ORDER BY is_pinned DESC, updated_at DESC`,
        args: [req.user.id],
      }),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Folio',
      user: { name: req.user.name, email: req.user.email },
      pages: pagesRes.rows.map((p) => ({
        id: p.id,
        title: p.title,
        icon: p.icon,
        color: p.color,
        sortOrder: Number(p.sort_order),
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      })),
      notes: notesRes.rows.map((n) => ({
        id: n.id,
        pageId: n.page_id,
        title: n.title,
        content: n.content,
        isPinned: Boolean(n.is_pinned),
        createdAt: n.created_at,
        updatedAt: n.updated_at,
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
