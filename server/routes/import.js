import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { formatZodError, importBackupSchema } from '../validation.js';

const router = Router();
router.use(requireAuth);

router.post('/', async (req, res, next) => {
  try {
    const parsed = importBackupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const { pages, notes, targetPageId } = parsed.data;
    if (pages.length === 0 && notes.length === 0) {
      return res.status(400).json({ error: 'No pages or notes found to import.' });
    }

    const now = new Date().toISOString();

    const orderRes = await db.execute({
      sql: 'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM pages WHERE user_id = ? AND deleted_at IS NULL',
      args: [req.user.id],
    });
    let nextOrder = Number(orderRes.rows[0]?.next_order ?? 0);

    // Map imported page IDs to newly created page IDs (non-destructive import!)
    const pageIdMap = new Map();
    const statements = [];
    let importedPages = 0;

    for (const p of pages) {
      const newPageId = crypto.randomUUID();
      if (p.id) pageIdMap.set(p.id, newPageId);
      statements.push({
        sql: `INSERT INTO pages (id, user_id, title, icon, color, sort_order, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [newPageId, req.user.id, p.title, p.icon, p.color, nextOrder++, now, now],
      });
      importedPages++;
    }

    // Resolve fallback page for notes without a matching page ID
    let fallbackPageId = null;
    if (targetPageId) {
      const check = await db.execute({
        sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
        args: [targetPageId, req.user.id],
      });
      if (check.rows.length > 0) fallbackPageId = targetPageId;
    }

    if (!fallbackPageId && notes.length > 0) {
      const firstNew = pageIdMap.values().next().value;
      if (firstNew) {
        fallbackPageId = firstNew;
      } else {
        const existingFirst = await db.execute({
          sql: 'SELECT id FROM pages WHERE user_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC LIMIT 1',
          args: [req.user.id],
        });
        if (existingFirst.rows.length > 0) {
          fallbackPageId = String(existingFirst.rows[0].id);
        } else {
          fallbackPageId = crypto.randomUUID();
          statements.push({
            sql: `INSERT INTO pages (id, user_id, title, icon, color, sort_order, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [fallbackPageId, req.user.id, 'Imported', 'file-text', 'slate', nextOrder++, now, now],
          });
          importedPages++;
        }
      }
    }

    // Preload existing user tags so imported tags reuse existing IDs
    const existingTagsRes = await db.execute({
      sql: 'SELECT id, name FROM tags WHERE user_id = ?',
      args: [req.user.id],
    });
    const tagMap = new Map(
      existingTagsRes.rows.map((r) => [String(r.name), String(r.id)])
    );

    let importedNotes = 0;
    for (const n of notes) {
      const resolvedPageId = (n.pageId && pageIdMap.get(n.pageId)) || fallbackPageId;
      if (!resolvedPageId) continue;

      const noteId = crypto.randomUUID();
      statements.push({
        sql: `INSERT INTO notes (id, user_id, page_id, title, content, is_pinned, is_hidden, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        args: [
          noteId,
          req.user.id,
          resolvedPageId,
          n.title || '',
          n.content || '',
          n.isPinned ? 1 : 0,
          now,
          now,
        ],
      });
      importedNotes++;

      if (n.tags && n.tags.length > 0) {
        for (const rawName of n.tags) {
          const name = String(rawName).trim().replace(/^#+/, '').toLowerCase().slice(0, 32);
          if (!name) continue;
          let tagId = tagMap.get(name);
          if (!tagId) {
            tagId = crypto.randomUUID();
            tagMap.set(name, tagId);
            statements.push({
              sql: 'INSERT OR IGNORE INTO tags (id, user_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)',
              args: [tagId, req.user.id, name, 'sage', now],
            });
          }
          statements.push({
            sql: 'INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)',
            args: [noteId, tagId],
          });
        }
      }
    }

    if (statements.length > 0) {
      await db.batch(statements, 'write');
    }

    return res.status(201).json({
      ok: true,
      importedPages,
      importedNotes,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
