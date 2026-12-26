import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { isValidUuid } from '../validation.js';

const router = Router();
router.use(requireAuth);

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

async function purgeExpiredTrash(userId) {
  const cutoffIso = new Date(Date.now() - TRASH_RETENTION_MS).toISOString();
  try {
    await db.batch(
      [
        {
          sql: 'DELETE FROM notes WHERE user_id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?',
          args: [userId, cutoffIso],
        },
        {
          sql: 'DELETE FROM pages WHERE user_id = ? AND deleted_at IS NOT NULL AND deleted_at <= ?',
          args: [userId, cutoffIso],
        },
      ],
      'write'
    );
  } catch {
    // Non-critical housekeeping
  }
}

router.get('/', async (req, res, next) => {
  try {
    await purgeExpiredTrash(req.user.id);

    const showHidden = req.vaultUnlocked;

    const [pagesRes, notesRes] = await Promise.all([
      db.execute({
        sql: `SELECT id, title, icon, color, deleted_at
              FROM pages
              WHERE user_id = ? AND deleted_at IS NOT NULL
              ORDER BY deleted_at DESC`,
        args: [req.user.id],
      }),
      db.execute({
        sql: `SELECT n.id, n.page_id, n.title, n.content, n.is_hidden, n.password_hash, n.deleted_at,
                     p.title AS page_title, p.deleted_at AS page_deleted_at
              FROM notes n
              LEFT JOIN pages p ON p.id = n.page_id
              WHERE n.user_id = ? AND n.deleted_at IS NOT NULL
              ${showHidden ? '' : 'AND n.is_hidden = 0'}
              ORDER BY n.deleted_at DESC`,
        args: [req.user.id],
      }),
    ]);

    return res.json({
      pages: pagesRes.rows.map((p) => ({
        id: String(p.id),
        title: String(p.title),
        icon: String(p.icon),
        color: String(p.color),
        deletedAt: String(p.deleted_at),
      })),
      notes: notesRes.rows.map((n) => ({
        id: String(n.id),
        pageId: String(n.page_id),
        pageTitle: String(n.page_title || 'Deleted page'),
        pageDeleted: Boolean(n.page_deleted_at),
        title: String(n.title ?? ''),
        preview: n.password_hash
          ? 'Password protected'
          : String(n.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 140),
        isHidden: Boolean(n.is_hidden),
        hasPassword: Boolean(n.password_hash),
        deletedAt: String(n.deleted_at),
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/pages/:id/restore', async (req, res, next) => {
  try {
    const pageId = req.params.id;
    if (!isValidUuid(pageId)) {
      return res.status(400).json({ error: 'Invalid page ID.' });
    }

    const resDb = await db.execute({
      sql: 'SELECT id, deleted_at FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL LIMIT 1',
      args: [pageId, req.user.id],
    });
    const page = resDb.rows[0];
    if (!page) {
      return res.status(404).json({ error: 'Trashed page not found.' });
    }

    // Restore the page and notes that were trashed with it
    await db.batch(
      [
        {
          sql: 'UPDATE pages SET deleted_at = NULL WHERE id = ? AND user_id = ?',
          args: [pageId, req.user.id],
        },
        {
          sql: 'UPDATE notes SET deleted_at = NULL WHERE page_id = ? AND user_id = ? AND deleted_at = ?',
          args: [pageId, req.user.id, String(page.deleted_at)],
        },
      ],
      'write'
    );

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/notes/:id/restore', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const noteRes = await db.execute({
      sql: 'SELECT id, page_id, is_hidden FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL LIMIT 1',
      args: [noteId, req.user.id],
    });
    const note = noteRes.rows[0];
    if (!note) {
      return res.status(404).json({ error: 'Trashed note not found.' });
    }
    if (Boolean(note.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }

    // Also restore parent page if it is currently in Trash
    await db.batch(
      [
        {
          sql: 'UPDATE pages SET deleted_at = NULL WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL',
          args: [String(note.page_id), req.user.id],
        },
        {
          sql: 'UPDATE notes SET deleted_at = NULL WHERE id = ? AND user_id = ?',
          args: [noteId, req.user.id],
        },
      ],
      'write'
    );

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/pages/:id', async (req, res, next) => {
  try {
    const pageId = req.params.id;
    if (!isValidUuid(pageId)) {
      return res.status(400).json({ error: 'Invalid page ID.' });
    }

    await db.batch(
      [
        {
          sql: 'DELETE FROM notes WHERE page_id = ? AND user_id = ?',
          args: [pageId, req.user.id],
        },
        {
          sql: 'DELETE FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL',
          args: [pageId, req.user.id],
        },
      ],
      'write'
    );

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/notes/:id', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const resDb = await db.execute({
      sql: 'DELETE FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL',
      args: [noteId, req.user.id],
    });
    if (resDb.rowsAffected === 0) {
      return res.status(404).json({ error: 'Trashed note not found.' });
    }

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/empty', async (req, res, next) => {
  try {
    await db.batch(
      [
        {
          sql: 'DELETE FROM notes WHERE user_id = ? AND deleted_at IS NOT NULL',
          args: [req.user.id],
        },
        {
          sql: 'DELETE FROM pages WHERE user_id = ? AND deleted_at IS NOT NULL',
          args: [req.user.id],
        },
      ],
      'write'
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
