import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './lib/api';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { NotesList } from './components/NotesList';
import { NoteEditor } from './components/NoteEditor';
import { PageModal } from './components/PageModal';
import { ConfirmModal, DeletePageModal } from './components/ConfirmModal';
import { AccountModal } from './components/AccountModal';
import { ToastContainer } from './components/Toast';
import { FolioLogo } from './components/Icons';
import type {
  Note,
  NoteSort,
  Page,
  PageColor,
  PageIcon,
  SaveState,
  ToastMessage,
  User,
  ViewSelection,
} from './types';

interface PendingSave {
  timer: ReturnType<typeof setTimeout> | null;
  dirty: Partial<Pick<Note, 'title' | 'content' | 'pageId'>>;
  version: number;
}

const SAVE_DEBOUNCE_MS = 550;

function readInitialDark(): boolean {
  if (typeof window === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(readInitialDark);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  const [pages, setPages] = useState<Page[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [view, setView] = useState<ViewSelection>({ kind: 'all' });
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState<NoteSort>('updated');
  const [focusMode, setFocusMode] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'editor'>('list');

  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Modals
  const [pageModal, setPageModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    page: Page | null;
  }>({ open: false, mode: 'create', page: null });
  const [deletingPage, setDeletingPage] = useState<Page | null>(null);
  const [deletingPageBusy, setDeletingPageBusy] = useState(false);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);
  const [deletingNoteBusy, setDeletingNoteBusy] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const pendingSavesRef = useRef<Map<string, PendingSave>>(new Map());
  const activeNoteIdRef = useRef<string | null>(null);
  activeNoteIdRef.current = activeNoteId;

  // Theme sync
  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('folio-theme', next ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next ? '#151513' : '#FAF9F6');
      return next;
    });
  }, []);

  // Toast helper
  const notify = useCallback(
    (message: string, tone: 'default' | 'success' | 'error' = 'default') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleUnauthorized = useCallback(() => {
    // Clear timers safely
    for (const entry of pendingSavesRef.current.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
    pendingSavesRef.current.clear();
    setUser(null);
    setPages([]);
    setNotes([]);
    setActiveNoteId(null);
    setSaveState('idle');
    notify('Your session expired. Please sign in again.', 'error');
  }, [notify]);

  // Flush a specific note's pending changes immediately to the backend
  const flushNoteSave = useCallback(
    async (noteId: string, options?: { keepalive?: boolean }) => {
      const entry = pendingSavesRef.current.get(noteId);
      if (!entry) return;
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }

      const payload = { ...entry.dirty };
      if (Object.keys(payload).length === 0) {
        pendingSavesRef.current.delete(noteId);
        return;
      }

      const versionAtSend = entry.version;
      entry.dirty = {};

      if (activeNoteIdRef.current === noteId) {
        setSaveState('saving');
      }

      try {
        const { note: saved } = await api.notes.update(noteId, payload, options);
        const latest = pendingSavesRef.current.get(noteId);

        if (!latest || latest.version === versionAtSend) {
          // No newer local edits occurred while request was in-flight
          pendingSavesRef.current.delete(noteId);
          setNotes((prev) => prev.map((n) => (n.id === noteId ? saved : n)));
          if (activeNoteIdRef.current === noteId) {
            setSaveState('saved');
          }
        } else {
          // Newer local edits exist; only sync updatedAt without clobbering text
          setNotes((prev) =>
            prev.map((n) =>
              n.id === noteId ? { ...n, updatedAt: saved.updatedAt } : n
            )
          );
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        // Re-queue unsaved payload so nothing is lost
        const current = pendingSavesRef.current.get(noteId);
        if (current) {
          current.dirty = { ...payload, ...current.dirty };
        } else {
          pendingSavesRef.current.set(noteId, {
            timer: null,
            dirty: payload,
            version: versionAtSend,
          });
        }
        if (activeNoteIdRef.current === noteId) {
          setSaveState('error');
        }
      }
    },
    [handleUnauthorized]
  );

  const flushAllSaves = useCallback(
    async (options?: { keepalive?: boolean }) => {
      const ids = Array.from(pendingSavesRef.current.keys());
      await Promise.all(ids.map((id) => flushNoteSave(id, options)));
    },
    [flushNoteSave]
  );

  const scheduleNoteSave = useCallback(
    (
      noteId: string,
      patch: Partial<Pick<Note, 'title' | 'content' | 'pageId'>>,
      immediate = false
    ) => {
      const existing = pendingSavesRef.current.get(noteId);
      if (existing?.timer) {
        clearTimeout(existing.timer);
      }

      const nextEntry: PendingSave = {
        timer: null,
        dirty: { ...(existing?.dirty ?? {}), ...patch },
        version: (existing?.version ?? 0) + 1,
      };
      pendingSavesRef.current.set(noteId, nextEntry);

      if (activeNoteIdRef.current === noteId) {
        setSaveState('saving');
      }

      if (immediate) {
        void flushNoteSave(noteId);
      } else {
        nextEntry.timer = setTimeout(() => {
          void flushNoteSave(noteId);
        }, SAVE_DEBOUNCE_MS);
      }
    },
    [flushNoteSave]
  );

  // Flush unsaved notes on tab close / reload
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingSavesRef.current.size > 0) {
        void flushAllSaves({ keepalive: true });
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [flushAllSaves]);

  // Load workspace data once authenticated
  const loadWorkspace = useCallback(async () => {
    setWorkspaceLoading(true);
    try {
      const [pagesRes, notesRes] = await Promise.all([
        api.pages.list(),
        api.notes.list({ sort: 'updated' }),
      ]);
      setPages(pagesRes.pages);
      setNotes(notesRes.notes);
      setActiveNoteId((prev) =>
        prev && notesRes.notes.some((n) => n.id === prev)
          ? prev
          : notesRes.notes[0]?.id ?? null
      );
      setSaveState('idle');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        notify(
          err instanceof Error ? err.message : 'Failed to load your notes.',
          'error'
        );
      }
    } finally {
      setWorkspaceLoading(false);
    }
  }, [handleUnauthorized, notify]);

  // Initial session check
  useEffect(() => {
    let cancelled = false;
    api.auth
      .me()
      .then(({ user: sessionUser }) => {
        if (cancelled) return;
        setUser(sessionUser);
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user) {
      void loadWorkspace();
    }
  }, [user?.id]);

  // Keep page note counts always accurate from live notes state
  const pagesWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) {
      counts.set(note.pageId, (counts.get(note.pageId) ?? 0) + 1);
    }
    return pages.map((p) => ({
      ...p,
      noteCount: counts.get(p.id) ?? 0,
    }));
  }, [pages, notes]);

  const pagesById = useMemo(() => {
    const map = new Map<string, Page>();
    for (const p of pagesWithCounts) map.set(p.id, p);
    return map;
  }, [pagesWithCounts]);

  const pinnedCount = useMemo(
    () => notes.filter((n) => n.isPinned).length,
    [notes]
  );

  const currentPage =
    view.kind === 'page' ? pagesById.get(view.pageId) ?? null : null;

  // Filtered & sorted notes list
  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = notes;

    if (q) {
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q)
      );
    } else if (view.kind === 'pinned') {
      list = list.filter((n) => n.isPinned);
    } else if (view.kind === 'page') {
      list = list.filter((n) => n.pageId === view.pageId);
    }

    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sort === 'created') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sort === 'title') {
        const aLabel = (a.title.trim() || a.content.trim() || 'Untitled').toLowerCase();
        const bLabel = (b.title.trim() || b.content.trim() || 'Untitled').toLowerCase();
        return aLabel.localeCompare(bLabel);
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [notes, view, searchQuery, sort]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? null,
    [notes, activeNoteId]
  );

  // Handlers
  const handleSelectView = useCallback(
    (next: ViewSelection) => {
      if (activeNoteId) void flushNoteSave(activeNoteId);
      setSearchQuery('');
      setView(next);
      setMobilePane('list');
      setFocusMode(false);
    },
    [activeNoteId, flushNoteSave]
  );

  const handleSelectNote = useCallback(
    (noteId: string) => {
      if (activeNoteId && activeNoteId !== noteId) {
        void flushNoteSave(activeNoteId);
      }
      setActiveNoteId(noteId);
      setMobilePane('editor');
      setSaveState(
        pendingSavesRef.current.has(noteId) ? 'saving' : 'idle'
      );
    },
    [activeNoteId, flushNoteSave]
  );

  const handleCreateNote = useCallback(async () => {
    const targetPageId =
      view.kind === 'page' && pagesById.has(view.pageId)
        ? view.pageId
        : pages[0]?.id;

    if (!targetPageId) {
      setPageModal({ open: true, mode: 'create', page: null });
      return;
    }

    if (activeNoteId) await flushNoteSave(activeNoteId);

    try {
      const { note } = await api.notes.create({
        pageId: targetPageId,
        title: '',
        content: '',
      });
      setNotes((prev) => [note, ...prev]);
      if (view.kind === 'pinned') {
        setView({ kind: 'page', pageId: targetPageId });
      }
      if (searchQuery) {
        setSearchQuery('');
      }
      setActiveNoteId(note.id);
      setMobilePane('editor');
      setSaveState('saved');
      requestAnimationFrame(() => titleInputRef.current?.focus());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        notify(
          err instanceof Error ? err.message : 'Could not create note.',
          'error'
        );
      }
    }
  }, [
    view,
    pagesById,
    pages,
    activeNoteId,
    searchQuery,
    flushNoteSave,
    handleUnauthorized,
    notify,
  ]);

  const handleChangeTitle = useCallback(
    (value: string) => {
      if (!activeNoteId) return;
      const now = new Date().toISOString();
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeNoteId ? { ...n, title: value, updatedAt: now } : n
        )
      );
      scheduleNoteSave(activeNoteId, { title: value });
    },
    [activeNoteId, scheduleNoteSave]
  );

  const handleChangeContent = useCallback(
    (value: string) => {
      if (!activeNoteId) return;
      const now = new Date().toISOString();
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeNoteId ? { ...n, content: value, updatedAt: now } : n
        )
      );
      scheduleNoteSave(activeNoteId, { content: value });
    },
    [activeNoteId, scheduleNoteSave]
  );

  const handleMoveToPage = useCallback(
    (targetPageId: string) => {
      if (!activeNote || activeNote.pageId === targetPageId) return;
      const targetPage = pagesById.get(targetPageId);
      const now = new Date().toISOString();
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeNote.id
            ? { ...n, pageId: targetPageId, updatedAt: now }
            : n
        )
      );
      scheduleNoteSave(activeNote.id, { pageId: targetPageId }, true);
      if (targetPage) {
        notify(`Moved to “${targetPage.title}”.`, 'success');
      }
    },
    [activeNote, pagesById, scheduleNoteSave, notify]
  );

  const handleTogglePin = useCallback(
    async (note: Note) => {
      const nextPinned = !note.isPinned;
      setNotes((prev) =>
        prev.map((n) =>
          n.id === note.id ? { ...n, isPinned: nextPinned } : n
        )
      );
      try {
        const { note: saved } = await api.notes.update(note.id, {
          isPinned: nextPinned,
        });
        setNotes((prev) =>
          prev.map((n) =>
            n.id === note.id ? { ...n, isPinned: saved.isPinned } : n
          )
        );
      } catch (err) {
        // Revert on error
        setNotes((prev) =>
          prev.map((n) =>
            n.id === note.id ? { ...n, isPinned: !nextPinned } : n
          )
        );
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
        } else {
          notify('Could not update pin state.', 'error');
        }
      }
    },
    [handleUnauthorized, notify]
  );

  const handleConfirmDeleteNote = useCallback(async () => {
    if (!deletingNote) return;
    setDeletingNoteBusy(true);
    const id = deletingNote.id;

    // Cancel pending debounced save for deleted note
    const pending = pendingSavesRef.current.get(id);
    if (pending?.timer) clearTimeout(pending.timer);
    pendingSavesRef.current.delete(id);

    try {
      await api.notes.remove(id);
      const remaining = notes.filter((n) => n.id !== id);
      setNotes(remaining);
      if (activeNoteId === id) {
        const fallback = visibleNotes.find((n) => n.id !== id) ?? remaining[0] ?? null;
        setActiveNoteId(fallback?.id ?? null);
        if (!fallback) setMobilePane('list');
      }
      setDeletingNote(null);
      notify('Note deleted.', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        notify(
          err instanceof Error ? err.message : 'Could not delete note.',
          'error'
        );
      }
    } finally {
      setDeletingNoteBusy(false);
    }
  }, [deletingNote, notes, visibleNotes, activeNoteId, handleUnauthorized, notify]);

  const handleSavePage = useCallback(
    async (payload: { title: string; icon: PageIcon; color: PageColor }) => {
      if (pageModal.mode === 'create') {
        const { page } = await api.pages.create(payload);
        setPages((prev) => [...prev, page]);
        setSearchQuery('');
        setView({ kind: 'page', pageId: page.id });
        setMobilePane('list');
        notify(`Created page “${page.title}”.`, 'success');
      } else if (pageModal.page) {
        const { page } = await api.pages.update(pageModal.page.id, payload);
        setPages((prev) => prev.map((p) => (p.id === page.id ? page : p)));
        notify(`Updated page “${page.title}”.`, 'success');
      }
    },
    [pageModal, notify]
  );

  const handleConfirmDeletePage = useCallback(
    async (moveToPageId?: string) => {
      if (!deletingPage) return;
      setDeletingPageBusy(true);
      await flushAllSaves();

      const deletedId = deletingPage.id;
      try {
        await api.pages.remove(deletedId, moveToPageId);

        setPages((prev) => prev.filter((p) => p.id !== deletedId));
        setNotes((prev) => {
          if (moveToPageId) {
            return prev.map((n) =>
              n.pageId === deletedId ? { ...n, pageId: moveToPageId } : n
            );
          }
          return prev.filter((n) => n.pageId !== deletedId);
        });

        if (moveToPageId) {
          setView({ kind: 'page', pageId: moveToPageId });
          notify('Notes moved and page deleted.', 'success');
        } else {
          if (view.kind === 'page' && view.pageId === deletedId) {
            setView({ kind: 'all' });
          }
          if (activeNote && activeNote.pageId === deletedId) {
            const nextNote = notes.find((n) => n.pageId !== deletedId) ?? null;
            setActiveNoteId(nextNote?.id ?? null);
          }
          notify(`Deleted page “${deletingPage.title}”.`, 'success');
        }
        setDeletingPage(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
        } else {
          notify(
            err instanceof Error ? err.message : 'Could not delete page.',
            'error'
          );
        }
      } finally {
        setDeletingPageBusy(false);
      }
    },
    [deletingPage, view, activeNote, notes, flushAllSaves, handleUnauthorized, notify]
  );

  const handleSignOut = useCallback(async () => {
    await flushAllSaves();
    try {
      await api.auth.logout();
    } catch {
      // Clear local session regardless
    }
    setAccountOpen(false);
    setUser(null);
    setPages([]);
    setNotes([]);
    setActiveNoteId(null);
    setView({ kind: 'all' });
    setSearchQuery('');
    setFocusMode(false);
  }, [flushAllSaves]);

  const handleAccountDeleted = useCallback(() => {
    for (const entry of pendingSavesRef.current.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
    pendingSavesRef.current.clear();
    setAccountOpen(false);
    setUser(null);
    setPages([]);
    setNotes([]);
    setActiveNoteId(null);
    setView({ kind: 'all' });
    notify('Your account has been permanently deleted.', 'default');
  }, [notify]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'k') {
        e.preventDefault();
        setFocusMode(false);
        setMobileSidebarOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if (mod && key === 's') {
        e.preventDefault();
        if (activeNoteId) {
          void flushNoteSave(activeNoteId);
          notify('Saved.', 'success');
        }
        return;
      }

      if (mod && key === 'n' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          void handleCreateNote();
        }
        return;
      }

      if (e.key === 'Escape' && focusMode && !pageModal.open && !deletingPage && !deletingNote && !accountOpen) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    user,
    activeNoteId,
    focusMode,
    pageModal.open,
    deletingPage,
    deletingNote,
    accountOpen,
    flushNoteSave,
    handleCreateNote,
    notify,
  ]);

  // Initial auth loading splash
  if (authLoading) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        <div className="flex flex-col items-center gap-3">
          <FolioLogo className="h-9 w-9 animate-pulse" />
          <span
            className="font-serif-editorial text-lg"
            style={{ color: 'var(--ink-muted)' }}
          >
            Folio
          </span>
        </div>
      </div>
    );
  }

  // Unauthenticated gate
  if (!user) {
    return (
      <>
        <AuthScreen
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onAuthenticated={(signedInUser, isNew) => {
            setUser(signedInUser);
            setView({ kind: 'all' });
            setSearchQuery('');
            if (isNew) {
              notify(`Welcome to Folio, ${signedInUser.name}!`, 'success');
            }
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const otherPagesForDelete = deletingPage
    ? pagesWithCounts.filter((p) => p.id !== deletingPage.id)
    : [];

  return (
    <div
      className="flex h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {/* Left Sidebar (Pages) */}
      {!focusMode && (
        <Sidebar
          user={user}
          pages={pagesWithCounts}
          totalNotesCount={notes.length}
          pinnedNotesCount={pinnedCount}
          view={view}
          searchQuery={searchQuery}
          isDark={isDark}
          mobileOpen={mobileSidebarOpen}
          searchInputRef={searchInputRef}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onSelectView={handleSelectView}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (q.trim()) setMobilePane('list');
          }}
          onCreatePage={() =>
            setPageModal({ open: true, mode: 'create', page: null })
          }
          onEditPage={(page) =>
            setPageModal({ open: true, mode: 'edit', page })
          }
          onDeletePage={(page) => setDeletingPage(page)}
          onToggleTheme={toggleTheme}
          onOpenAccount={() => setAccountOpen(true)}
        />
      )}

      {/* Middle Notes Column */}
      {!focusMode && (
        <div
          className={`h-full w-full md:w-auto ${
            mobilePane === 'editor' ? 'hidden md:flex' : 'flex'
          }`}
        >
          <NotesList
            notes={visibleNotes}
            pagesById={pagesById}
            activeNoteId={activeNoteId}
            currentPage={currentPage}
            view={view}
            searchQuery={searchQuery}
            sort={sort}
            isDark={isDark}
            canCreateNote={pages.length > 0}
            onOpenSidebar={() => setMobileSidebarOpen(true)}
            onSelectNote={handleSelectNote}
            onCreateNote={handleCreateNote}
            onTogglePin={handleTogglePin}
            onDeleteNote={(note) => setDeletingNote(note)}
            onEditPage={(page) =>
              setPageModal({ open: true, mode: 'edit', page })
            }
            onDeletePage={(page) => setDeletingPage(page)}
            onSortChange={setSort}
            onClearSearch={() => setSearchQuery('')}
          />
        </div>
      )}

      {/* Right Editor Pane */}
      <div
        className={`h-full min-w-0 flex-1 ${
          mobilePane === 'list' && !focusMode ? 'hidden md:flex' : 'flex'
        }`}
      >
        {workspaceLoading && notes.length === 0 && pages.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <span className="text-sm" style={{ color: 'var(--ink-muted)' }}>
              Loading your workspace…
            </span>
          </div>
        ) : (
          <NoteEditor
            note={activeNote}
            pages={pagesWithCounts}
            saveState={saveState}
            isDark={isDark}
            focusMode={focusMode}
            canCreateNote={pages.length > 0}
            titleInputRef={titleInputRef}
            onChangeTitle={handleChangeTitle}
            onChangeContent={handleChangeContent}
            onMoveToPage={handleMoveToPage}
            onTogglePin={() => activeNote && void handleTogglePin(activeNote)}
            onDeleteNote={() => activeNote && setDeletingNote(activeNote)}
            onRetrySave={() => activeNote && void flushNoteSave(activeNote.id)}
            onToggleFocusMode={() => setFocusMode((v) => !v)}
            onBackToList={() => {
              if (activeNoteId) void flushNoteSave(activeNoteId);
              setMobilePane('list');
            }}
            onCreateNote={handleCreateNote}
            onCreatePage={() =>
              setPageModal({ open: true, mode: 'create', page: null })
            }
          />
        )}
      </div>

      {/* Modals */}
      <PageModal
        open={pageModal.open}
        mode={pageModal.mode}
        initialPage={pageModal.page}
        isDark={isDark}
        onSave={handleSavePage}
        onClose={() =>
          setPageModal((prev) => ({ ...prev, open: false, page: null }))
        }
      />

      <DeletePageModal
        page={deletingPage}
        otherPages={otherPagesForDelete}
        loading={deletingPageBusy}
        onConfirm={handleConfirmDeletePage}
        onCancel={() => !deletingPageBusy && setDeletingPage(null)}
      />

      <ConfirmModal
        open={Boolean(deletingNote)}
        title={`Delete “${deletingNote?.title.trim() || 'Untitled note'}”?`}
        description="This note will be permanently removed from your database. This action cannot be undone."
        confirmLabel="Delete note"
        loading={deletingNoteBusy}
        onConfirm={handleConfirmDeleteNote}
        onCancel={() => !deletingNoteBusy && setDeletingNote(null)}
      />

      <AccountModal
        open={accountOpen}
        user={user}
        totalPages={pages.length}
        totalNotes={notes.length}
        onUserUpdated={setUser}
        onSignOut={handleSignOut}
        onAccountDeleted={handleAccountDeleted}
        onNotify={notify}
        onClose={() => setAccountOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
