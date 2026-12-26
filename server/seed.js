import crypto from 'node:crypto';
import { db } from './db.js';

export async function seedStarterWorkspace(userId) {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 60_000).toISOString();

  const personalPageId = crypto.randomUUID();
  const ideasPageId = crypto.randomUUID();

  await db.batch(
    [
      {
        sql: `INSERT INTO pages (id, user_id, title, icon, color, sort_order, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [personalPageId, userId, 'Personal', 'feather', 'sage', 0, earlier, now],
      },
      {
        sql: `INSERT INTO pages (id, user_id, title, icon, color, sort_order, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [ideasPageId, userId, 'Ideas', 'lightbulb', 'amber', 1, earlier, earlier],
      },
      {
        sql: `INSERT INTO notes (id, user_id, page_id, title, content, is_pinned, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          userId,
          personalPageId,
          'Welcome to Folio',
          `A calm, quiet place for everything you want to remember.

Your notes and pages are saved automatically to the database, so you can sign in from anywhere and pick up right where you left off.

### A few things to try
- [x] Create your first note
- [ ] Add a new page in the sidebar to organize a topic
- [ ] Switch to **Preview** to read your formatted notes cleanly
- [ ] Toggle **Focus mode** when you just want space to write

> Simplicity is about subtracting the obvious and adding the meaningful.

*Feel free to edit or delete these starter notes whenever you're ready.*`,
          1,
          now,
          now,
        ],
      },
      {
        sql: `INSERT INTO notes (id, user_id, page_id, title, content, is_pinned, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          userId,
          ideasPageId,
          'Weekend reading & thoughts',
          `Quick sparks and books worth coming back to:

- Essays on calm design and minimal tools
- Notes from morning walks
- Draft outline for next month's project

You can also move any note between pages using the page selector above the editor.`,
          0,
          earlier,
          earlier,
        ],
      },
    ],
    'write'
  );
}
