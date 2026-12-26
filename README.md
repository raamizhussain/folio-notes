# Folio

A calm, aesthetic, cloud-synced notes web application built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, and **libSQL / Turso**.

Organize thoughts into customizable **pages** and **tags**, type freely in a distraction-free **editor** (with slash commands, split preview, images, and version history), protect sensitive notes with a **Hidden Vault** passkey or **per-note passwords**, and access everything securely from anywhere online.

## Features

- **Pages, Notes & Tags** — Create, edit (rename, icon, color), reorder (drag-and-drop), and soft-delete pages and notes. Drag any note card onto a page in the sidebar to move it instantly. Add cross-page `#tags` with autocomplete and sidebar filtering.
- **Hidden Vault & Note Passwords** — Set a personal passkey to lock private notes away inside the **Hidden Vault** (hidden from search, All Notes, and exports). Add a password directly to any individual note so its content is never sent over the wire until unlocked.
- **Trash (30-Day Recovery)** — Deleted pages and notes move to Trash for 30 days with one-click Restore, Delete Forever, and Empty Trash.
- **Rich Writing Experience** — Warm paper light mode & warm obsidian dark mode, `Newsreader` serif headings, `Inter` body text, `Write / Split / Preview` views, formatting toolbar, clickable task checkboxes, **slash command menu (`/`)**, and **image attachments** (toolbar upload, paste, or drag-and-drop, stored safely inside Turso).
- **Version History** — Automatic snapshots while editing (plus manual snapshots) with preview and one-click undoable restore.
- **Quick Switcher (`⌘K` / `⌘P`)** — Instantly jump to any note, page, tag, view, or action.
- **Backup & Portability** — Export all notes to JSON, import JSON backups or multiple `.md`/`.txt` files, and download individual notes as `.md`.
- **Accounts, Security & Active Sessions** — Open signups with salted `scrypt` password hashing, `HttpOnly` SHA-256-hashed database sessions, **Active Sessions** manager with *"Sign out all other devices"*, **Forgot Password & Email Verification** (via Resend API), and **DB-backed rate limiting / exponential login backoff** that persists across Render restarts.
- **Installable PWA** — Install Folio on your phone or desktop as a standalone app with offline banner and automatic save retry.

---

## Run Locally

```bash
npm install
npm run dev
```
- Frontend: `http://localhost:5173`
- API server: `http://localhost:3001`
- Uses `./data/folio.db` automatically if `DATABASE_URL` is unset.

---

## Environment Variables (Render / Production)

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `DATABASE_URL` | Yes | Turso `libsql://...` database URL |
| `DATABASE_AUTH_TOKEN` | Yes | Turso **Database Auth Token** (`rw`) |
| `RESEND_API_KEY` | Optional | API key from [resend.com](https://resend.com) for live Forgot Password & Email Verification emails |
| `EMAIL_FROM` | Optional | Sender address, e.g. `Folio Notes <onboarding@resend.dev>` |
| `APP_URL` | Optional | Public URL of your deployed site (e.g. `https://folio-notes.onrender.com`) |

All tables and additive column migrations run automatically on startup — no manual SQL needed.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl / ⌘ + K` or `P` | Quick Switcher |
| `Ctrl / ⌘ + N` | New note (when not typing) |
| `Ctrl / ⌘ + S` | Save immediately |
| `Ctrl / ⌘ + B` / `I` | Bold / Italic selected text |
| `/` | Open slash command menu inside editor |
| `Tab` | Indent 2 spaces inside editor |
| `Esc` | Exit focus mode / close modal or menu |
