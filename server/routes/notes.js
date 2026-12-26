import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import {
  getUnlockedNoteIdsForSession,
  hashPassword,
  isNoteUnlockedForSession,
  NOTE_UNLOCK_DURATION_MS,
  requireAuth,
  verifyPassword,
} from '../auth.js';
import { createRateLimiter } from '../rateLimit.js';
import {
  createNoteSchema,
  formatZodError,
  isValidUuid,
  noteLockSchema,
  noteUnlockSchema,
  updateNoteSchema,
} from '../validation.js';

const router = Router();
router.use(requireAuth);

const unlockLimiter = createRateLimiter({
  prefix: 'note-unlock',
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyFn: (req) => `${req.user?.id || req.ip}:${req.params?.id || ''}`,
});

const VERSION_MIN_INTERVAL_MS = 2 * 60 * 1000; // Auto-snapshot at most every 2 min
const MAX_VERSIONS_PER_NOTE = 30;

async function fetchTagsByNoteIds(userId, noteIds) {
  const map = new Map();
  if (!noteIds || noteIds.length === 0) return map;

  const placeholders = noteIds.map(() => '?').join(', ');
  const res = await db.execute({
    sql: `SELECT nt.note_id, t.id, t.name, t.color
          FROM note_tags nt
          INNER JOIN tags t ON t.id = nt.tag_id
          WHERE t.user_id = ? AND nt.note_id IN (${placeholders})
          ORDER BY t.name ASC`,
    args: [userId, ...noteIds],
  });

  for (const row of res.rows) {
    const nid = String(row.note_id);
    const list = map.get(nid) || [];
    list.push({
      id: String(row.id),
      name: String(row.name),
      color: String(row.color),
    });
    map.set(nid, list);
  }
  return map;
}

async function setNoteTags(userId, noteId, tagIds) {
  await db.execute({
    sql: 'DELETE FROM note_tags WHERE note_id = ?',
    args: [noteId],
  });
  if (!tagIds || tagIds.length === 0) return;

  const unique = Array.from(new Set(tagIds));
  const placeholders = unique.map(() => '?').join(', ');
  const validRes = await db.execute({
    sql: `SELECT id FROM tags WHERE user_id = ? AND id IN (${placeholders})`,
    args: [userId, ...unique],
  });

  if (validRes.rows.length > 0) {
    await db.batch(
      validRes.rows.map((r) => ({
        sql: 'INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?, ?)',
        args: [noteId, String(r.id)],
      })),
      'write'
    );
  }
}

async function recordVersionSnapshot({ userId, noteId, title, content, force = false }) {
  try {
    const latestRes = await db.execute({
      sql: `SELECT id, title, content, created_at
            FROM note_versions
            WHERE note_id = ? AND user_id = ?
            ORDER BY created_at DESC
            LIMIT 1`,
      args: [noteId, userId],
    });
    const latest = latestRes.rows[0];

    if (latest && !force) {
      const sameContent =
        String(latest.title ?? '') === String(title ?? '') &&
        String(latest.content ?? '') === String(content ?? '');
      if (sameContent) return;

      const elapsedMs = Date.now() - new Date(String(latest.created_at)).getTime();
      if (elapsedMs < VERSION_MIN_INTERVAL_MS) return;
    }

    if (latest && force) {
      const sameContent =
        String(latest.title ?? '') === String(title ?? '') &&
        String(latest.content ?? '') === String(content ?? '');
      if (sameContent) return;
    }

    await db.execute({
      sql: `INSERT INTO note_versions (id, user_id, note_id, title, content, created_at)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [crypto.randomUUID(), userId, noteId, title, content, new Date().toISOString()],
    });

    // Trim beyond latest MAX_VERSIONS_PER_NOTE snapshots
    const countRes = await db.execute({
      sql: `SELECT id FROM note_versions
            WHERE note_id = ? AND user_id = ?
            ORDER BY created_at DESC
            LIMIT -1 OFFSET ?`,
      args: [noteId, userId, MAX_VERSIONS_PER_NOTE],
    });
    if (countRes.rows.length > 0) {
      const oldIds = countRes.rows.map((r) => String(r.id));
      const placeholders = oldIds.map(() => '?').join(', ');
      await db.execute({
        sql: `DELETE FROM note_versions WHERE id IN (${placeholders})`,
        args: oldIds,
      });
    }
  } catch (err) {
    // Version snapshotting must never block saving the user's note
    console.error('Version snapshot warning:', err?.message || err);
  }
}

function serializeNote(row, { tags = [], unlockedIds = new Set() } = {}) {
  const id = String(row.id);
  const hasPassword = Boolean(row.password_hash);
  const isLocked = hasPassword && !unlockedIds.has(id);

  return {
    id,
    pageId: String(row.page_id),
    title: String(row.title ?? ''),
    // Never leak protected note content over the wire while locked
    content: isLocked ? '' : String(row.content ?? ''),
    isPinned: Boolean(row.is_pinned),
    isHidden: Boolean(row.is_hidden),
    hasPassword,
    isLocked,
    tags,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

router.get('/', async (req, res, next) => {
  try {
    const wantsHidden = req.query.hidden === 'true' || req.query.hidden === '1';

    if (wantsHidden && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }

    const conditions = ['n.user_id = ?', 'n.deleted_at IS NULL'];
    const args = [req.user.id];

    if (wantsHidden) {
      conditions.push('n.is_hidden = 1');
    } else {
      conditions.push('n.is_hidden = 0');
    }

    const pageId = typeof req.query.pageId === 'string' ? req.query.pageId.trim() : '';
    if (pageId) {
      if (!isValidUuid(pageId)) {
        return res.status(400).json({ error: 'Invalid page ID.' });
      }
      conditions.push('n.page_id = ?');
      args.push(pageId);
    }

    const tagId = typeof req.query.tagId === 'string' ? req.query.tagId.trim() : '';
    if (tagId) {
      if (!isValidUuid(tagId)) {
        return res.status(400).json({ error: 'Invalid tag ID.' });
      }
      conditions.push(
        'EXISTS (SELECT 1 FROM note_tags nt WHERE nt.note_id = n.id AND nt.tag_id = ?)'
      );
      args.push(tagId);
    }

    if (req.query.pinned === 'true' || req.query.pinned === '1') {
      conditions.push('n.is_pinned = 1');
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q) {
      const escaped = q.replace(/[\\%_]/g, '\\$&');
      const pattern = `%${escaped}%`;
      // Do not match locked note contents during search
      conditions.push(
        "(n.title LIKE ? ESCAPE '\\' OR (n.password_hash IS NULL AND n.content LIKE ? ESCAPE '\\'))"
      );
      args.push(pattern, pattern);
    }

    const sortParam = typeof req.query.sort === 'string' ? req.query.sort : 'updated';
    let orderBy = 'n.is_pinned DESC, n.updated_at DESC';
    if (sortParam === 'created') {
      orderBy = 'n.is_pinned DESC, n.created_at DESC';
    } else if (sortParam === 'title') {
      orderBy =
        "n.is_pinned DESC, LOWER(COALESCE(NULLIF(n.title, ''), n.content)) ASC, n.updated_at DESC";
    }

    const [result, unlockedIds] = await Promise.all([
      db.execute({
        sql: `SELECT n.id, n.page_id, n.title, n.content, n.is_pinned, n.is_hidden, n.password_hash, n.created_at, n.updated_at
              FROM notes n
              WHERE ${conditions.join(' AND ')}
              ORDER BY ${orderBy}`,
        args,
      }),
      getUnlockedNoteIdsForSession(req.sessionHash),
    ]);

    const noteIds = result.rows.map((r) => String(r.id));
    const tagsByNote = await fetchTagsByNoteIds(req.user.id, noteIds);

    return res.json({
      notes: result.rows.map((row) =>
        serializeNote(row, {
          tags: tagsByNote.get(String(row.id)) || [],
          unlockedIds,
        })
      ),
    });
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
      sql: `SELECT id, page_id, title, content, is_pinned, is_hidden, password_hash, created_at, updated_at
            FROM notes
            WHERE id = ? AND user_id = ? AND deleted_at IS NULL
            LIMIT 1`,
      args: [noteId, req.user.id],
    });

    const row = result.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    if (Boolean(row.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault to view this note.' });
    }

    const [tagsMap, unlockedIds] = await Promise.all([
      fetchTagsByNoteIds(req.user.id, [noteId]),
      getUnlockedNoteIdsForSession(req.sessionHash),
    ]);

    return res.json({
      note: serializeNote(row, {
        tags: tagsMap.get(noteId) || [],
        unlockedIds,
      }),
    });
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

    const { pageId, title, content, isPinned, isHidden, tagIds } = parsed.data;

    if (isHidden && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }

    const pageRes = await db.execute({
      sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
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
          sql: `INSERT INTO notes (id, user_id, page_id, title, content, is_pinned, is_hidden, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            id,
            req.user.id,
            pageId,
            title,
            content,
            isPinned ? 1 : 0,
            isHidden ? 1 : 0,
            now,
            now,
          ],
        },
        {
          sql: 'UPDATE pages SET updated_at = ? WHERE id = ? AND user_id = ?',
          args: [now, pageId, req.user.id],
        },
      ],
      'write'
    );

    if (tagIds && tagIds.length > 0) {
      await setNoteTags(req.user.id, id, tagIds);
    }

    const tagsMap = await fetchTagsByNoteIds(req.user.id, [id]);

    return res.status(201).json({
      note: {
        id,
        pageId,
        title,
        content,
        isPinned,
        isHidden,
        hasPassword: false,
        isLocked: false,
        tags: tagsMap.get(id) || [],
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
      sql: `SELECT id, page_id, title, content, is_hidden, password_hash
            FROM notes
            WHERE id = ? AND user_id = ? AND deleted_at IS NULL
            LIMIT 1`,
      args: [noteId, req.user.id],
    });
    const existing = existingRes.rows[0];
    if (!existing) {
      return res.status(404).json({ error: 'Note not found.' });
    }

    const { pageId, title, content, isPinned, isHidden, tagIds } = parsed.data;

    // Vault guard for hidden notes
    if ((Boolean(existing.is_hidden) || isHidden !== undefined) && !req.vaultUnlocked) {
      // Allow hiding a regular note if user already set a vault passkey and unlocked it
      if (isHidden === true || Boolean(existing.is_hidden)) {
        return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
      }
    }

    // Lock guard: do not allow modifying content/title/page/tags while password-locked
    const hasPassword = Boolean(existing.password_hash);
    const unlocked = hasPassword
      ? await isNoteUnlockedForSession(req.sessionHash, noteId)
      : true;

    const editingContent =
      title !== undefined || content !== undefined || pageId !== undefined || tagIds !== undefined;
    if (hasPassword && !unlocked && editingContent) {
      return res.status(403).json({ error: 'Unlock this note before editing it.' });
    }

    if (pageId !== undefined) {
      const targetPageRes = await db.execute({
        sql: 'SELECT id FROM pages WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
        args: [pageId, req.user.id],
      });
      if (targetPageRes.rows.length === 0) {
        return res.status(404).json({ error: 'Target page not found.' });
      }
    }

    // Save previous content as a version snapshot (throttled to every 2 min)
    if (
      (title !== undefined && title !== String(existing.title ?? '')) ||
      (content !== undefined && content !== String(existing.content ?? ''))
    ) {
      await recordVersionSnapshot({
        userId: req.user.id,
        noteId,
        title: String(existing.title ?? ''),
        content: String(existing.content ?? ''),
      });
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
    if (isHidden !== undefined) {
      updates.push('is_hidden = ?');
      args.push(isHidden ? 1 : 0);
      if (isHidden) {
        updates.push('is_pinned = 0');
      }
    }

    const now = new Date().toISOString();
    const onlyMetaToggle =
      title === undefined && content === undefined && pageId === undefined && tagIds === undefined;

    if (!onlyMetaToggle) {
      updates.push('updated_at = ?');
      args.push(now);
    }

    if (updates.length > 0) {
      args.push(noteId, req.user.id);
      await db.execute({
        sql: `UPDATE notes SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
        args,
      });
    }

    if (tagIds !== undefined) {
      await setNoteTags(req.user.id, noteId, tagIds);
    }

    const [updatedRes, tagsMap, unlockedIds] = await Promise.all([
      db.execute({
        sql: `SELECT id, page_id, title, content, is_pinned, is_hidden, password_hash, created_at, updated_at
              FROM notes
              WHERE id = ? AND user_id = ?
              LIMIT 1`,
        args: [noteId, req.user.id],
      }),
      fetchTagsByNoteIds(req.user.id, [noteId]),
      getUnlockedNoteIdsForSession(req.sessionHash),
    ]);

    return res.json({
      note: serializeNote(updatedRes.rows[0], {
        tags: tagsMap.get(noteId) || [],
        unlockedIds,
      }),
    });
  } catch (err) {
    return next(err);
  }
});

// Soft-delete note to Trash (30-day recovery)
router.delete('/:id', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const existing = await db.execute({
      sql: 'SELECT id, is_hidden FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
      args: [noteId, req.user.id],
    });
    const row = existing.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (Boolean(row.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }

    const now = new Date().toISOString();
    await db.execute({
      sql: 'UPDATE notes SET deleted_at = ?, is_pinned = 0 WHERE id = ? AND user_id = ?',
      args: [now, noteId, req.user.id],
    });

    return res.json({ ok: true, deletedId: noteId, trashed: true });
  } catch (err) {
    return next(err);
  }
});

// ─── Per-Note Password Lock ───────────────────────────────────────────────────

router.post('/:id/lock', unlockLimiter, async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }
    const parsed = noteLockSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const existingRes = await db.execute({
      sql: 'SELECT password_hash, is_hidden FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
      args: [noteId, req.user.id],
    });
    const row = existingRes.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (Boolean(row.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }

    if (row.password_hash) {
      if (!parsed.data.currentPassword) {
        return res.status(400).json({ error: 'Please enter the current note password.' });
      }
      const ok = await verifyPassword(parsed.data.currentPassword, String(row.password_hash));
      if (!ok) {
        return res.status(400).json({ error: 'Current note password is incorrect.' });
      }
    }

    const hash = await hashPassword(parsed.data.password);
    const unlockedUntil = new Date(Date.now() + NOTE_UNLOCK_DURATION_MS).toISOString();

    await db.batch(
      [
        {
          sql: 'UPDATE notes SET password_hash = ? WHERE id = ? AND user_id = ?',
          args: [hash, noteId, req.user.id],
        },
        {
          sql: 'DELETE FROM note_unlocks WHERE note_id = ?',
          args: [noteId],
        },
        {
          sql: 'INSERT OR REPLACE INTO note_unlocks (session_hash, note_id, unlocked_until) VALUES (?, ?, ?)',
          args: [req.sessionHash, noteId, unlockedUntil],
        },
      ],
      'write'
    );

    return res.json({ ok: true, hasPassword: true, isLocked: false });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/lock', unlockLimiter, async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }
    const parsed = noteUnlockSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const existingRes = await db.execute({
      sql: 'SELECT password_hash, is_hidden FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
      args: [noteId, req.user.id],
    });
    const row = existingRes.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (!row.password_hash) {
      return res.json({ ok: true, hasPassword: false, isLocked: false });
    }

    const valid = await verifyPassword(parsed.data.password, String(row.password_hash));
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect note password.' });
    }

    await db.batch(
      [
        {
          sql: 'UPDATE notes SET password_hash = NULL WHERE id = ? AND user_id = ?',
          args: [noteId, req.user.id],
        },
        {
          sql: 'DELETE FROM note_unlocks WHERE note_id = ?',
          args: [noteId],
        },
      ],
      'write'
    );

    return res.json({ ok: true, hasPassword: false, isLocked: false });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/unlock', unlockLimiter, async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }
    const parsed = noteUnlockSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    const result = await db.execute({
      sql: `SELECT id, page_id, title, content, is_pinned, is_hidden, password_hash, created_at, updated_at
            FROM notes
            WHERE id = ? AND user_id = ? AND deleted_at IS NULL
            LIMIT 1`,
      args: [noteId, req.user.id],
    });
    const row = result.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (Boolean(row.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }
    if (!row.password_hash) {
      const tagsMap = await fetchTagsByNoteIds(req.user.id, [noteId]);
      return res.json({ note: serializeNote(row, { tags: tagsMap.get(noteId) || [] }) });
    }

    const valid = await verifyPassword(parsed.data.password, String(row.password_hash));
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect note password.' });
    }

    const unlockedUntil = new Date(Date.now() + NOTE_UNLOCK_DURATION_MS).toISOString();
    await db.execute({
      sql: 'INSERT OR REPLACE INTO note_unlocks (session_hash, note_id, unlocked_until) VALUES (?, ?, ?)',
      args: [req.sessionHash, noteId, unlockedUntil],
    });

    const tagsMap = await fetchTagsByNoteIds(req.user.id, [noteId]);
    return res.json({
      note: serializeNote(row, {
        tags: tagsMap.get(noteId) || [],
        unlockedIds: new Set([noteId]),
      }),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/lock-now', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }
    await db.execute({
      sql: 'DELETE FROM note_unlocks WHERE session_hash = ? AND note_id = ?',
      args: [req.sessionHash, noteId],
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// ─── Note Version History ─────────────────────────────────────────────────────

router.get('/:id/versions', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const noteRes = await db.execute({
      sql: 'SELECT id, is_hidden, password_hash FROM notes WHERE id = ? AND user_id = ? LIMIT 1',
      args: [noteId, req.user.id],
    });
    const note = noteRes.rows[0];
    if (!note) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (Boolean(note.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }
    if (note.password_hash) {
      const unlocked = await isNoteUnlockedForSession(req.sessionHash, noteId);
      if (!unlocked) {
        return res.status(403).json({ error: 'Unlock this note to view its history.' });
      }
    }

    const versionsRes = await db.execute({
      sql: `SELECT id, title, content, created_at
            FROM note_versions
            WHERE note_id = ? AND user_id = ?
            ORDER BY created_at DESC
            LIMIT 30`,
      args: [noteId, req.user.id],
    });

    return res.json({
      versions: versionsRes.rows.map((v) => ({
        id: String(v.id),
        title: String(v.title ?? ''),
        content: String(v.content ?? ''),
        createdAt: String(v.created_at),
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/versions', async (req, res, next) => {
  try {
    const noteId = req.params.id;
    if (!isValidUuid(noteId)) {
      return res.status(400).json({ error: 'Invalid note ID.' });
    }

    const noteRes = await db.execute({
      sql: 'SELECT id, title, content, is_hidden, password_hash FROM notes WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1',
      args: [noteId, req.user.id],
    });
    const note = noteRes.rows[0];
    if (!note) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (note.password_hash && !(await isNoteUnlockedForSession(req.sessionHash, noteId))) {
      return res.status(403).json({ error: 'Unlock this note first.' });
    }

    await recordVersionSnapshot({
      userId: req.user.id,
      noteId,
      title: String(note.title ?? ''),
      content: String(note.content ?? ''),
      force: true,
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/versions/:versionId/restore', async (req, res, next) => {
  try {
    const { id: noteId, versionId } = req.params;
    if (!isValidUuid(noteId) || !isValidUuid(versionId)) {
      return res.status(400).json({ error: 'Invalid ID.' });
    }

    const noteRes = await db.execute({
      sql: `SELECT id, page_id, title, content, is_pinned, is_hidden, password_hash, created_at, updated_at
            FROM notes
            WHERE id = ? AND user_id = ? AND deleted_at IS NULL
            LIMIT 1`,
      args: [noteId, req.user.id],
    });
    const note = noteRes.rows[0];
    if (!note) {
      return res.status(404).json({ error: 'Note not found.' });
    }
    if (Boolean(note.is_hidden) && !req.vaultUnlocked) {
      return res.status(403).json({ error: 'Unlock your Hidden Vault first.' });
    }
    if (note.password_hash && !(await isNoteUnlockedForSession(req.sessionHash, noteId))) {
      return res.status(403).json({ error: 'Unlock this note first.' });
    }

    const verRes = await db.execute({
      sql: 'SELECT title, content FROM note_versions WHERE id = ? AND note_id = ? AND user_id = ? LIMIT 1',
      args: [versionId, noteId, req.user.id],
    });
    const version = verRes.rows[0];
    if (!version) {
      return res.status(404).json({ error: 'Snapshot not found.' });
    }

    // Save current version first so restoring itself is undoable
    await recordVersionSnapshot({
      userId: req.user.id,
      noteId,
      title: String(note.title ?? ''),
      content: String(note.content ?? ''),
      force: true,
    });

    const now = new Date().toISOString();
    await db.execute({
      sql: 'UPDATE notes SET title = ?, content = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      args: [String(version.title ?? ''), String(version.content ?? ''), now, noteId, req.user.id],
    });

    const [updatedRes, tagsMap, unlockedIds] = await Promise.all([
      db.execute({
        sql: `SELECT id, page_id, title, content, is_pinned, is_hidden, password_hash, created_at, updated_at
              FROM notes WHERE id = ? AND user_id = ? LIMIT 1`,
        args: [noteId, req.user.id],
      }),
      fetchTagsByNoteIds(req.user.id, [noteId]),
      getUnlockedNoteIdsForSession(req.sessionHash),
    ]);

    return res.json({
      note: serializeNote(updatedRes.rows[0], {
        tags: tagsMap.get(noteId) || [],
        unlockedIds,
      }),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
