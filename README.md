# Folio

A calm, aesthetic, cloud-synced notes web application built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, and **libSQL / Turso** (a serverless virtual cloud database).

Organize your thoughts into customizable **pages**, type freely in a distraction-free **editor** (with Markdown formatting & interactive checklists), and securely access your notes from anywhere online.

## Features

- **Pages & Notes Management** — Create, edit (rename, icon, color), and delete both pages and notes. Deleting a page lets you either move its notes to another page or permanently remove them.
- **Calm, Aesthetic Writing Surface** — Warm alabaster paper light mode and warm obsidian dark mode, paired with `Newsreader` editorial serif headings, `Inter` body text, and `JetBrains Mono` code typography.
- **Write & Preview Modes** — Type naturally or use the subtle formatting toolbar (`⌘B`, `⌘I`, headings, lists, checklists, quotes, code, dividers). Toggle **Preview** to read cleanly formatted notes with clickable task checkboxes.
- **Auto-Save & Zero Data Loss** — Every change saves automatically to the database with optimistic UI updates, version-safe debouncing, and tab-close flush protection.
- **Instant Search, Pinning & Focus Mode** — Filter notes across all pages (`⌘K`), pin important notes, sort by updated/created/title, move notes between pages, and hide sidebars for distraction-free writing.
- **Secure Virtual Database & Auth** — Multi-user accounts with salted `scrypt` password hashing, `HttpOnly` SHA-256-hashed database sessions, per-user ownership isolation on every SQL query, rate-limited auth endpoints, security headers, and one-click JSON backup export.
- **Deployable Anywhere** — Works out of the box locally with SQLite (`file:./data/folio.db`) and seamlessly switches to **Turso** (cloud virtual database) via environment variables on **Render**, **Vercel**, **Railway**, **Fly.io**, or **Docker**.

---

## Run Locally

### 1. Install dependencies
```bash
npm install
```

### 2. Start development server (API + Frontend)
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- API server: `http://localhost:3001`
- Local database file is automatically created at `./data/folio.db` (no setup required!).

### 3. Production build check
```bash
npm run build
npm start
```
Then open `http://localhost:3001`.

---

## Connect a Virtual Cloud Database (Turso)

To access your notes from any device online, connect a free **Turso** cloud database (libSQL):

1. Create a free account at [turso.tech](https://turso.tech) and create a new database (e.g. `folio-notes`).
2. Copy your **Database URL** (`libsql://...`) and generate an **Auth Token**.
3. Set these two environment variables in your hosting platform (or local `.env`):
   ```env
   DATABASE_URL=libsql://your-db-name-your-org.turso.io
   DATABASE_AUTH_TOKEN=your-turso-auth-token
   ```
   *(The app also accepts `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.)*

Tables and indexes are created automatically on the first request — no manual SQL migrations needed.

---

## Deploy Online

### Option A: Render (Easiest single-service deploy — `render.yaml` included)
1. Push this repository to GitHub.
2. Sign in to [render.com](https://render.com) → **New** → **Blueprint** → select your repo (or **Web Service** with build `npm ci --include=dev && npm run build`, start `npm start`).
3. Add environment variables:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = your Turso `libsql://...` URL
   - `DATABASE_AUTH_TOKEN` = your Turso auth token
4. Deploy! Render provides free HTTPS automatically.

### Option B: Vercel (`vercel.json` + `api/index.js` included)
1. Push this repository to GitHub.
2. Import the repo at [vercel.com](https://vercel.com).
3. Add environment variables:
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = your Turso `libsql://...` URL
   - `DATABASE_AUTH_TOKEN` = your Turso auth token
4. Deploy! Frontend builds to `dist/` and `/api/*` runs via Vercel serverless functions.

### Option C: Docker (Railway, Fly.io, VPS)
```bash
docker build -t folio-notes .
docker run -p 3001:3001 \
  -e NODE_ENV=production \
  -e DATABASE_URL="libsql://your-db.turso.io" \
  -e DATABASE_AUTH_TOKEN="your-token" \
  folio-notes
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl / ⌘ + K` | Search across all notes |
| `Ctrl / ⌘ + N` | New note (when not typing in a field) |
| `Ctrl / ⌘ + S` | Save immediately |
| `Ctrl / ⌘ + B` | Bold selected text |
| `Ctrl / ⌘ + I` | Italic selected text |
| `Tab` | Indent 2 spaces inside editor |
| `Esc` | Exit focus mode / close modal |

---

## Health Check
`GET /api/health` returns database connectivity status and mode (`local-sqlite` or `cloud-libsql`).
