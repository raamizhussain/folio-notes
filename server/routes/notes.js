import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  createNoteSchema,
  formatZodError,
  isValidUuid,
  updateNoteSchema,
} from '../validation.js';

const router = Router();
router.use(requireAuth);

function serializeNote(row) {
  return {
    id: String(row.id),
    pageId: String(row.page_id),
    title: String(row.title ?? ''),
    content: String(row.content ?? ''),
    isPinned: Boolean(row.is_pinned),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

router.get('/', async (req, res, next) => {
  try {
    const conditions = ['user_id = ?'];
    const args = [req.user.id];

    const pageId = typeof req.query.pageId === 'string' ? req.query.pageId.trim() : '';
    if (pageId) {
      if (!isValidUuid(pageId)) {
        return res.status(400).json({ error: 'Invalid page ID.' });
      }
      conditions.push('page_id = ?');
      args.push(pageId);
    }

    if (req.query.pinned === 'true' || req.query.pinned === '1') {
      conditions.push('is_pinned = 1');
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q) {
      const escaped = q.replace(/[\\%_]/g, '\\$&');
      const pattern = `%${escaped}%`;
      conditions.push("(title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')");
      args.push(pattern, pattern);
    }

    const sortParam = typeof req.query.sort === 'string' ? req.query.sort : 'updated';
    let orderBy = 'is_pinned DESC, updated_at DESC';
    if (sortParam === 'created') {
      orderBy = 'is_pinned DESC, created_at DESC';
    } else if (sortParam === 'title') {
      orderBy = 'is_pinned DESC, LOWER(COALESCE(NULLIF(title, \'\'), content)) ASC, updated_at DESC';
    }

    const result = await db.execute({
      sql: `SELECT id, page_id, title, content, is_pinned, created_at, updated_at
            FROM notes
            WHERE ${conditions.join(' AND ')}
            ORDER BY ${orderBy}`,
      args,
    });

    return res.json({ notes: result.rows.map(serializeNote) });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const result = await db.execute({
      sql: `SELECT id, page_id, title, content, is_pinned, created_at, updated_at
            FROM notes
            WHERE id = ? AND user_id = ?
            LIMIT 1`,
      args: [noteId, req.user.id],
    });

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    return res.json({ note: serializeNote(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = createNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { pageId, title, content, isPinned } = parsed.data;

    // Verify page ownership
    const pageRes = await db.execute({
      sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? LIMIT 1',
      args: [pageId, req.user.id],
    });
    if (pageRes.rows.length === 0) {
      return res.status(404).json({ error: 'Page not found.' });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await db.batch(
      [
        {
          sql: `INSERT INTO notes (id, user_id, page_id, title, content, is_pinned, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [id, req.user.id, pageId, title, content, isPinned ? 1 : 0, now, now],
        },
        {
          sql: 'UPDATE pages SET updated_at = ? WHERE id = ? AND user_id = ?',
          args: [now, pageId, req.user.id],
        },
      ],
      'write'
    );

    return res.status(201).json({
      note: {
        id,
        pageId,
        title,
        content,
        isPinned,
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
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const parsed = updateNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const existingRes = await db.execute({
      sql: 'SELECT id, page_id FROM notes WHERE id = ? AND user_id = ? LIMIT 1',
      args: [noteId, req.user.id],
    });
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    const { pageId, title, content, isPinned } = parsed.data;
    if (pageId !== undefined) {
      const targetPageRes = await db.execute({
        sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? LIMIT 1',
        args: [pageId, req.user.id],
      });
      if (targetPageRes.rows.length === 0) {
        return res.status(404).json({ error: 'Target page not found.' });
      }
    }

    const updates = [];
    const args = [];

    if (pageId !== undefined) {
      updates.push('page_id = ?');
      args.push(pageId);
    }
    if (title !== undefined) {
      updates.push('title = ?');
      args.push(title);
    }
    if (content !== undefined) {
      updates.push('content = ?');
      args.push(content);
    }
    if (isPinned !== undefined) {
      updates.push('is_pinned = ?');
      args.push(isPinned ? 1 : 0);
    }

    const now = new Date().toISOString();
    // Avoid bumping updated_at when ONLY pinning/unpinning? Actually keeping updated_at updated is fine and predictable.
    const onlyPinned =
      isPinned !== undefined &&
      pageId === undefined &&
      title === undefined &&
      content === undefined;

    if (!onlyPinned) {
      updates.push('updated_at = ?');
      args.push(now);
    }

    args.push(noteId, req.user.id);

    await db.execute({
      sql: `UPDATE notes SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
      args,
    });

    const updatedRes = await db.execute({
      sql: `SELECT id, page_id, title, content, is_pinned, created_at, updated_at
            FROM notes
            WHERE id = ? AND user_id = ?
            LIMIT 1`,
      args: [noteId, req.user.id],
    });

    return res.json({ note: serializeNote(updatedRes.rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const result = await db.execute({
      sql: 'DELETE FROM notes WHERE id = ? AND user_id = ?',
      args: [noteId, req.user.id],
    });

    if (result.rowsAffected === 0) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    return res.json({ ok: true, deletedId: noteId });
  } catch (err) {
    return next(err);
  }
});

export default router;
