import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  createPageSchema,
  formatZodError,
  isValidUuid,
  reorderPagesSchema,
  updatePageSchema,
} from '../validation.js';

const router = Router();
router.use(requireAuth);

function serializePage(row) {
  return {
    id: String(row.id),
    title: String(row.title),
    icon: String(row.icon),
    color: String(row.color),
    sortOrder: Number(row.sort_order ?? 0),
    noteCount: Number(row.note_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

router.get('/', async (req, res, next) => {
  try {
    const result = await db.execute({
      sql: `SELECT p.id, p.title, p.icon, p.color, p.sort_order, p.created_at, p.updated_at,
                   COUNT(n.id) AS note_count
            FROM pages p
            LEFT JOIN notes n
              ON n.page_id = p.id
             AND n.user_id = p.user_id
             AND n.deleted_at IS NULL
             AND n.is_hidden = 0
            WHERE p.user_id = ? AND p.deleted_at IS NULL
            GROUP BY p.id
            ORDER BY p.sort_order ASC, p.created_at ASC`,
      args: [req.user.id],
    });

    return res.json({ pages: result.rows.map(serializePage) });
  } catch (err) {
    return next(err);
  }
});

router.post('/reorder', async (req, res, next) => {
  try {
    const parsed = reorderPagesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { orderedIds } = parsed.data;
    const statements = orderedIds.map((id, idx) => ({
      sql: 'UPDATE pages SET sort_order = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
      args: [idx, id, req.user.id],
    }));

    await db.batch(statements, 'write');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = createPageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const orderRes = await db.execute({
      sql: 'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM pages WHERE user_id = ? AND deleted_at IS NULL',
      args: [req.user.id],
    });
    const nextOrder = Number(orderRes.rows[0]?.next_order ?? 0);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const { title, icon, color } = parsed.data;

    await db.execute({
      sql: `INSERT INTO pages (id, user_id, title, icon, color, sort_order, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, req.user.id, title, icon, color, nextOrder, now, now],
    });

    return res.status(201).json({
      page: {
        id,
        title,
        icon,
        color,
        sortOrder: nextOrder,
        noteCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const pageId = req.params.id;
    if (!isValidUuid(pageId)) {
      return res.status(400).json({ error: 'Invalid page ID.' });
    }

    const parsed = updatePageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const existingRes = await db.execute({
      sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
      args: [pageId, req.user.id],
    });
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Page not found.' });
    }

    const updates = [];
    const args = [];
    const { title, icon, color, sortOrder } = parsed.data;

    if (title !== undefined) {
      updates.push('title = ?');
      args.push(title);
    }
    if (icon !== undefined) {
      updates.push('icon = ?');
      args.push(icon);
    }
    if (color !== undefined) {
      updates.push('color = ?');
      args.push(color);
    }
    if (sortOrder !== undefined) {
      updates.push('sort_order = ?');
      args.push(sortOrder);
    }

    const now = new Date().toISOString();
    updates.push('updated_at = ?');
    args.push(now, pageId, req.user.id);

    await db.execute({
      sql: `UPDATE pages SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
      args,
    });

    const updatedRes = await db.execute({
      sql: `SELECT p.id, p.title, p.icon, p.color, p.sort_order, p.created_at, p.updated_at,
                   COUNT(n.id) AS note_count
            FROM pages p
            LEFT JOIN notes n
              ON n.page_id = p.id
             AND n.user_id = p.user_id
             AND n.deleted_at IS NULL
             AND n.is_hidden = 0
            WHERE p.id = ? AND p.user_id = ?
            GROUP BY p.id
            LIMIT 1`,
      args: [pageId, req.user.id],
    });

    return res.json({ page: serializePage(updatedRes.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

// Soft-delete page to Trash (with optional moveTo for its active notes)
router.delete('/:id', async (req, res, next) => {
  try {
    const pageId = req.params.id;
    if (!isValidUuid(pageId)) {
      return res.status(400).json({ error: 'Invalid page ID.' });
    }

    const moveTo =
      typeof req.query.moveTo === 'string' && req.query.moveTo.trim()
        ? req.query.moveTo.trim()
        : null;

    const existingRes = await db.execute({
      sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
      args: [pageId, req.user.id],
    });
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Page not found.' });
    }

    const now = new Date().toISOString();

    if (moveTo) {
      if (!isValidUuid(moveTo) || moveTo === pageId) {
        return res.status(400).json({ error: 'Invalid destination page.' });
      }
      const targetRes = await db.execute({
        sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
        args: [moveTo, req.user.id],
      });
      if (targetRes.rows.length === 0) {
        return res.status(404).json({ error: 'Destination page not found.' });
      }

      await db.batch(
        [
          {
            sql: 'UPDATE notes SET page_id = ? WHERE page_id = ? AND user_id = ? AND deleted_at IS NULL',
            args: [moveTo, pageId, req.user.id],
          },
          {
            sql: 'UPDATE pages SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?',
            args: [now, now, pageId, req.user.id],
          },
        ],
        'write'
      );
    } else {
      await db.batch(
        [
          {
            sql: 'UPDATE notes SET deleted_at = ?, is_pinned = 0 WHERE page_id = ? AND user_id = ? AND deleted_at IS NULL',
            args: [now, pageId, req.user.id],
          },
          {
            sql: 'UPDATE pages SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?',
            args: [now, now, pageId, req.user.id],
          },
        ],
        'write'
      );
    }

    return res.json({ ok: true, deletedId: pageId, trashed: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
