import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  createTagSchema,
  formatZodError,
  isValidUuid,
  updateTagSchema,
} from '../validation.js';

const router = Router();
router.use(requireAuth);

function serializeTag(row) {
  return {
    id: String(row.id),
    name: String(row.name),
    color: String(row.color),
    noteCount: Number(row.note_count ?? 0),
    createdAt: String(row.created_at),
  };
}

router.get('/', async (req, res, next) => {
  try {
    const result = await db.execute({
      sql: `SELECT t.id, t.name, t.color, t.created_at,
                   COUNT(DISTINCT n.id) AS note_count
            FROM tags t
            LEFT JOIN note_tags nt ON nt.tag_id = t.id
            LEFT JOIN notes n
              ON n.id = nt.note_id
             AND n.user_id = t.user_id
             AND n.deleted_at IS NULL
             AND n.is_hidden = 0
            WHERE t.user_id = ?
            GROUP BY t.id
            ORDER BY t.name ASC`,
      args: [req.user.id],
    });
    return res.json({ tags: result.rows.map(serializeTag) });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = createTagSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { name, color } = parsed.data;
    if (!name) {
      return res.status(400).json({ error: 'Tag name cannot be empty.' });
    }

    // Return existing tag if duplicate name for this user
    const existing = await db.execute({
      sql: 'SELECT id, name, color, created_at FROM tags WHERE user_id = ? AND name = ? LIMIT 1',
      args: [req.user.id, name],
    });
    if (existing.rows.length > 0) {
      return res.json({ tag: serializeTag({ ...existing.rows[0], note_count: 0 }) });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute({
      sql: 'INSERT INTO tags (id, user_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [id, req.user.id, name, color, now],
    });

    return res.status(201).json({
      tag: { id, name, color, noteCount: 0, createdAt: now },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const tagId = req.params.id;
    if (!isValidUuid(tagId)) {
      return res.status(400).json({ error: 'Invalid tag ID.' });
    }
    const parsed = updateTagSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const updates = [];
    const args = [];
    if (parsed.data.name !== undefined) {
      if (!parsed.data.name) {
        return res.status(400).json({ error: 'Tag name cannot be empty.' });
      }
      updates.push('name = ?');
      args.push(parsed.data.name);
    }
    if (parsed.data.color !== undefined) {
      updates.push('color = ?');
      args.push(parsed.data.color);
    }
    args.push(tagId, req.user.id);

    const resDb = await db.execute({
      sql: `UPDATE tags SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
      args,
    });
    if (resDb.rowsAffected === 0) {
      return res.status(404).json({ error: 'Tag not found.' });
    }

    const updated = await db.execute({
      sql: 'SELECT id, name, color, created_at FROM tags WHERE id = ? AND user_id = ? LIMIT 1',
      args: [tagId, req.user.id],
    });
    return res.json({ tag: serializeTag({ ...updated.rows[0], note_count: 0 }) });
  } catch (err) {
    if (String(err?.message || '').includes('UNIQUE constraint')) {
      return res.status(409).json({ error: 'A tag with that name already exists.' });
    }
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const tagId = req.params.id;
    if (!isValidUuid(tagId)) {
      return res.status(400).json({ error: 'Invalid tag ID.' });
    }

    const resDb = await db.execute({
      sql: 'DELETE FROM tags WHERE id = ? AND user_id = ?',
      args: [tagId, req.user.id],
    });
    if (resDb.rowsAffected === 0) {
      return res.status(404).json({ error: 'Tag not found.' });
    }
    return res.json({ ok: true, deletedId: tagId });
  } catch (err) {
    return next(err);
  }
});

export default router;
