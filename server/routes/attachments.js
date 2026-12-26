import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  formatZodError,
  isValidUuid,
  uploadAttachmentSchema,
} from '../validation.js';

const router = Router();
router.use(requireAuth);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB per image

router.post('/', async (req, res, next) => {
  try {
    const parsed = uploadAttachmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { noteId, filename, mimeType, dataBase64 } = parsed.data;
    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0) {
      return res.status(400).json({ error: 'Uploaded image is empty.' });
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({ error: 'Images must be 2 MB or smaller.' });
    }

    if (noteId) {
      const noteCheck = await db.execute({
        sql: 'SELECT id FROM notes WHERE id = ? AND user_id = ? LIMIT 1',
        args: [noteId, req.user.id],
      });
      if (noteCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Note not found.' });
      }
    }

    const id = crypto.randomUUID();
    const safeName = filename.replace(/[\r\n"\\]/g, '_').slice(0, 120);
    const now = new Date().toISOString();

    await db.execute({
      sql: `INSERT INTO attachments (id, user_id, note_id, filename, mime_type, size_bytes, data_base64, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, req.user.id, noteId || null, safeName, mimeType, buffer.length, cleanBase64, now],
    });

    return res.status(201).json({
      attachment: {
        id,
        filename: safeName,
        mimeType,
        sizeBytes: buffer.length,
        url: `/api/attachments/${id}`,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid attachment ID.' });
    }

    const result = await db.execute({
      sql: `SELECT filename, mime_type, data_base64
            FROM attachments
            WHERE id = ? AND user_id = ?
            LIMIT 1`,
      args: [id, req.user.id],
    });

    const row = result.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Image not found.' });
    }

    const buffer = Buffer.from(String(row.data_base64), 'base64');
    res.setHeader('Content-Type', String(row.mime_type));
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Length', String(buffer.length));
    return res.end(buffer);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!isValidUuid(id)) {
      return res.status(400).json({ error: 'Invalid attachment ID.' });
    }
    await db.execute({
      sql: 'DELETE FROM attachments WHERE id = ? AND user_id = ?',
      args: [id, req.user.id],
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
