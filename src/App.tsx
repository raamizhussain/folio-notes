import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mail, WifiOff, X } from 'lucide-react';
import { api, ApiError } from './lib/api';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { NotesList } from './components/NotesList';
import { NoteEditor } from './components/NoteEditor';
import { PageModal } from './components/PageModal';
import { ConfirmModal, DeletePageModal } from './components/ConfirmModal';
import { AccountModal } from './components/AccountModal';
import { CommandPalette } from './components/CommandPalette';
import { MobileNav } from './components/MobileNav';
import { TrashView } from './components/TrashView';
import { VaultGate } from './components/VaultGate';
import { VersionHistoryDrawer } from './components/VersionHistoryDrawer';
import { NoteLockModal } from './components/NoteLockModal';
import { ToastContainer } from './components/Toast';
import { FolioLogo } from './components/Icons';
import type {
  Note,
  NoteSort,
  Page,
  PageColor,
  PageIcon,
  SaveState,
  Tag,
  ToastMessage,
  User,
  ViewSelection,
} from './types';

interface PendingSave {
  timer: ReturnType<typeof setTimeout> | null;
  dirty: Partial<Pick<Note, 'title' | 'content' | 'pageId'>>;
  version: number;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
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
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const pendingShortcutActionRef = useRef<string | null>(null);

  const [pages, setPages] = useState<Page[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [hiddenNotes, setHiddenNotes] = useState<Note[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [trashCount, setTrashCount] = useState(0);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);

  const [view, setView] = useState<ViewSelection>({ kind: 'all' });
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState<NoteSort>('updated');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('folio-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [focusMode, setFocusMode] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'editor'>('list');

  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Modals / overlays
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lockModalNote, setLockModalNote] = useState<Note | null>(null);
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

  // Capture PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      notify('Folio installed!', 'success');
    }
    setDeferredInstallPrompt(null);
  }, [deferredInstallPrompt, notify]);

  const handleUnauthorized = useCallback(() => {
    for (const entry of pendingSavesRef.current.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
    pendingSavesRef.current.clear();
    setUser(null);
    setVaultUnlocked(false);
    setPages([]);
    setNotes([]);
    setHiddenNotes([]);
    setTags([]);
    setActiveNoteId(null);
    setSaveState('idle');
    notify('Your session expired. Please sign in again.', 'error');
  }, [notify]);

  const updateNoteInState = useCallback((updated: Note) => {
    if (updated.isHidden) {
      setNotes((prev) => prev.filter((n) => n.id !== updated.id));
      setHiddenNotes((prev) => {
        const exists = prev.some((n) => n.id === updated.id);
        return exists
          ? prev.map((n) => (n.id === updated.id ? updated : n))
          : [updated, ...prev];
      });
    } else {
      setHiddenNotes((prev) => prev.filter((n) => n.id !== updated.id));
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === updated.id);
        return exists
          ? prev.map((n) => (n.id === updated.id ? updated : n))
          : [updated, ...prev];
      });
    }
  }, []);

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
          pendingSavesRef.current.delete(noteId);
          updateNoteInState(saved);
          if (activeNoteIdRef.current === noteId) {
            setSaveState('saved');
          }
        } else {
          const patchTime = (list: Note[]) =>
            list.map((n) =>
              n.id === noteId ? { ...n, updatedAt: saved.updatedAt } : n
            );
          setNotes(patchTime);
          setHiddenNotes(patchTime);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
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
    [handleUnauthorized, updateNoteInState]
  );

  const flushAllSaves = useCallback(
    async (options?: { keepalive?: boolean }) => {
      const ids = Array.from(pendingSavesRef.current.keys());
      await Promise.all(ids.map((id) => flushNoteSave(id, options)));
    },
    [flushNoteSave]
  );

  // Track online/offline & retry pending saves when back online
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (pendingSavesRef.current.size > 0) {
        void flushAllSaves();
        notify('Back online — syncing pending changes.', 'success');
      }
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushAllSaves, notify]);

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

  const loadHiddenNotes = useCallback(async () => {
    try {
      const { notes: hidden } = await api.notes.list({ hidden: true });
      setHiddenNotes(hidden);
    } catch {
      setHiddenNotes([]);
    }
  }, []);

  const loadTrashCount = useCallback(async () => {
    try {
      const { pages: tp, notes: tn } = await api.trash.list();
      setTrashCount(tp.length + tn.length);
    } catch {
      // Non-critical
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    setWorkspaceLoading(true);
    try {
      const [pagesRes, notesRes, tagsRes] = await Promise.all([
        api.pages.list(),
        api.notes.list({ sort: 'updated' }),
        api.tags.list(),
      ]);
      setPages(pagesRes.pages);
      setNotes(notesRes.notes);
      setTags(tagsRes.tags);
      setActiveNoteId((prev) => {
        if (prev && notesRes.notes.some((n) => n.id === prev)) return prev;
        return notesRes.notes[0]?.id ?? null;
      });
      setSaveState('idle');
      void loadTrashCount();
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
  }, [handleUnauthorized, loadTrashCount, notify]);

  // Handle ?verify= and ?reset= links cleanly on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verify = params.get('verify');
    const reset = params.get('reset');
    const action = params.get('action');
    const initialView = params.get('view');

    if (reset) {
      setResetToken(reset);
    }

    if (initialView === 'hidden') {
      setView({ kind: 'hidden' });
      params.delete('view');
      const next = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${next ? `?${next}` : ''}`);
    }

    if (action === 'new') {
      pendingShortcutActionRef.current = 'new';
      params.delete('action');
      const next = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${next ? `?${next}` : ''}`);
    }

    if (verify) {
      api.auth
        .verifyEmail(verify)
        .then(() => {
          setUser((u) => (u ? { ...u, emailVerified: true } : u));
          notify('Email verified successfully!', 'success');
        })
        .catch((err) => {
          notify(
            err instanceof Error ? err.message : 'Verification link is invalid or expired.',
            'error'
          );
        })
        .finally(() => {
          params.delete('verify');
          const next = params.toString();
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${next ? `?${next}` : ''}`
          );
        });
    }
  }, [notify]);

  // Initial session check
  useEffect(() => {
    let cancelled = false;
    api.auth
      .me()
      .then((res) => {
        if (cancelled) return;
        setUser(res.user);
        setEmailConfigured(Boolean(res.emailConfigured));
        setVaultUnlocked(Boolean(res.vaultUnlocked));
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

  // Execute PWA home-screen shortcut (?action=new) once pages finish loading
  useEffect(() => {
    if (
      user &&
      !workspaceLoading &&
      pendingShortcutActionRef.current === 'new' &&
      pages.length > 0
    ) {
      pendingShortcutActionRef.current = null;
      void handleCreateNote();
    }
  }, [user, workspaceLoading, pages.length]);

  useEffect(() => {
    if (user && vaultUnlocked) {
      void loadHiddenNotes();
    } else {
      setHiddenNotes([]);
    }
  }, [user?.id, vaultUnlocked, loadHiddenNotes]);

  // Live derived counts
  const pagesWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) {
      counts.set(note.pageId, (counts.get(note.pageId) ?? 0) + 1);
    }
    return pages.map((p) => ({ ...p, noteCount: counts.get(p.id) ?? 0 }));
  }, [pages, notes]);

  const tagsWithCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) {
      for (const t of note.tags || []) {
        counts.set(t.id, (counts.get(t.id) ?? 0) + 1);
      }
    }
    return tags.map((t) => ({ ...t, noteCount: counts.get(t.id) ?? 0 }));
  }, [tags, notes]);

  const pagesById = useMemo(
    () => new Map(pagesWithCounts.map((p) => [p.id, p])),
    [pagesWithCounts]
  );

  const pinnedCount = useMemo(
    () => notes.filter((n) => n.isPinned).length,
    [notes]
  );

  const currentPage =
    view.kind === 'page' ? pagesById.get(view.pageId) ?? null : null;
  const currentTag =
    view.kind === 'tag'
      ? tagsWithCounts.find((t) => t.id === view.tagId) ?? null
      : null;

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = view.kind === 'hidden' && !q ? hiddenNotes : notes;

    if (q) {
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          (!n.isLocked && n.content.toLowerCase().includes(q))
      );
    } else if (view.kind === 'pinned') {
      list = list.filter((n) => n.isPinned);
    } else if (view.kind === 'page') {
      list = list.filter((n) => n.pageId === view.pageId);
    } else if (view.kind === 'tag') {
      list = list.filter((n) => n.tags?.some((t) => t.id === view.tagId));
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
  }, [notes, hiddenNotes, view, searchQuery, sort]);

  const activeNote = useMemo(() => {
    if (!activeNoteId) return null;
    return (
      notes.find((n) => n.id === activeNoteId) ??
      (vaultUnlocked ? hiddenNotes.find((n) => n.id === activeNoteId) : null) ??
      null
    );
  }, [notes, hiddenNotes, activeNoteId, vaultUnlocked]);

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
      setSaveState(pendingSavesRef.current.has(noteId) ? 'saving' : 'idle');
    },
    [activeNoteId, flushNoteSave]
  );

  const handleCreateNote = useCallback(async () => {
    const isHidden = view.kind === 'hidden' && vaultUnlocked;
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
        isHidden,
        tagIds: view.kind === 'tag' ? [view.tagId] : undefined,
      });
      updateNoteInState(note);
      if (view.kind === 'pinned' || view.kind === 'trash') {
        setView({ kind: 'page', pageId: targetPageId });
      }
      if (searchQuery) setSearchQuery('');
      setActiveNoteId(note.id);
      setMobilePane('editor');
      setSaveState('saved');
      requestAnimationFrame(() => titleInputRef.current?.focus());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) handleUnauthorized();
      else notify(err instanceof Error ? err.message : 'Could not create note.', 'error');
    }
  }, [
    view,
    vaultUnlocked,
    pagesById,
    pages,
    activeNoteId,
    searchQuery,
    flushNoteSave,
    updateNoteInState,
    handleUnauthorized,
    notify,
  ]);

  const handleChangeTitle = useCallback(
    (value: string) => {
      if (!activeNoteId) return;
      const now = new Date().toISOString();
      const apply = (list: Note[]) =>
        list.map((n) =>
          n.id === activeNoteId ? { ...n, title: value, updatedAt: now } : n
        );
      setNotes(apply);
      setHiddenNotes(apply);
      scheduleNoteSave(activeNoteId, { title: value });
    },
    [activeNoteId, scheduleNoteSave]
  );

  const handleChangeContent = useCallback(
    (value: string) => {
      if (!activeNoteId) return;
      const now = new Date().toISOString();
      const apply = (list: Note[]) =>
        list.map((n) =>
          n.id === activeNoteId ? { ...n, content: value, updatedAt: now } : n
        );
      setNotes(apply);
      setHiddenNotes(apply);
      scheduleNoteSave(activeNoteId, { content: value });
    },
    [activeNoteId, scheduleNoteSave]
  );

  const handleChangeTags = useCallback(
    async (tagIds: string[]) => {
      if (!activeNote) return;
      try {
        const { note: saved } = await api.notes.update(activeNote.id, { tagIds });
        updateNoteInState(saved);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update tags.', 'error');
      }
    },
    [activeNote, updateNoteInState, notify]
  );

  const handleCreateTag = useCallback(
    async (name: string): Promise<Tag | null> => {
      try {
        const palette: PageColor[] = [
          'sage',
          'terracotta',
          'amber',
          'ocean',
          'plum',
          'rose',
          'slate',
        ];
        const color = palette[tags.length % palette.length];
        const { tag } = await api.tags.create({ name, color });
        setTags((prev) =>
          prev.some((t) => t.id === tag.id) ? prev : [...prev, tag].sort((a, b) => a.name.localeCompare(b.name))
        );
        return tag;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not create tag.', 'error');
        return null;
      }
    },
    [tags.length, notify]
  );

  const handleDeleteTag = useCallback(
    async (tag: Tag) => {
      try {
        await api.tags.remove(tag.id);
        setTags((prev) => prev.filter((t) => t.id !== tag.id));
        const strip = (list: Note[]) =>
          list.map((n) => ({ ...n, tags: n.tags.filter((t) => t.id !== tag.id) }));
        setNotes(strip);
        setHiddenNotes(strip);
        if (view.kind === 'tag' && view.tagId === tag.id) {
          setView({ kind: 'all' });
        }
        notify(`Removed tag #${tag.name}.`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not remove tag.', 'error');
      }
    },
    [view, notify]
  );

  const handleMoveNoteToPage = useCallback(
    async (noteId: string, targetPageId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target || target.pageId === targetPageId) return;
      const targetPage = pagesById.get(targetPageId);
      const now = new Date().toISOString();
      setNotes((prev) =>
        prev.map((n) =>
          n.id === noteId ? { ...n, pageId: targetPageId, updatedAt: now } : n
        )
      );
      scheduleNoteSave(noteId, { pageId: targetPageId }, true);
      if (targetPage) notify(`Moved to “${targetPage.title}”.`, 'success');
    },
    [notes, pagesById, scheduleNoteSave, notify]
  );

  const handleTogglePin = useCallback(
    async (note: Note) => {
      const nextPinned = !note.isPinned;
      setNotes((prev) =>
        prev.map((n) => (n.id === note.id ? { ...n, isPinned: nextPinned } : n))
      );
      try {
        const { note: saved } = await api.notes.update(note.id, { isPinned: nextPinned });
        updateNoteInState(saved);
      } catch (err) {
        setNotes((prev) =>
          prev.map((n) => (n.id === note.id ? { ...n, isPinned: !nextPinned } : n))
        );
        if (err instanceof ApiError && err.status === 401) handleUnauthorized();
        else notify('Could not update pin state.', 'error');
      }
    },
    [updateNoteInState, handleUnauthorized, notify]
  );

  const handleToggleHidden = useCallback(async () => {
    if (!activeNote) return;
    if (!vaultUnlocked) {
      setView({ kind: 'hidden' });
      notify('Unlock or set up your Hidden Vault passkey first.', 'default');
      return;
    }
    await flushNoteSave(activeNote.id);
    try {
      const nextHidden = !activeNote.isHidden;
      const { note: saved } = await api.notes.update(activeNote.id, {
        isHidden: nextHidden,
      });
      updateNoteInState(saved);
      notify(
        nextHidden ? 'Note moved to Hidden Vault.' : 'Note restored from Hidden Vault.',
        'success'
      );
      if (nextHidden && view.kind !== 'hidden') {
        const fallback = notes.find((n) => n.id !== activeNote.id) ?? null;
        setActiveNoteId(fallback?.id ?? null);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update note visibility.', 'error');
    }
  }, [activeNote, vaultUnlocked, flushNoteSave, updateNoteInState, view.kind, notes, notify]);

  const handleLockNoteNow = useCallback(async () => {
    if (!activeNote) return;
    await flushNoteSave(activeNote.id);
    try {
      await api.notes.lockNow(activeNote.id);
      const lockIt = (list: Note[]) =>
        list.map((n) =>
          n.id === activeNote.id ? { ...n, isLocked: true, content: '' } : n
        );
      setNotes(lockIt);
      setHiddenNotes(lockIt);
      notify('Note locked.', 'success');
    } catch {
      notify('Could not lock note.', 'error');
    }
  }, [activeNote, flushNoteSave, notify]);

  const handleLockVault = useCallback(async () => {
    await flushAllSaves();
    try {
      await api.auth.vaultLock();
    } catch {
      // Ignore
    }
    setVaultUnlocked(false);
    setHiddenNotes([]);
    if (activeNote?.isHidden) setActiveNoteId(null);
    notify('Hidden Vault locked.', 'success');
  }, [flushAllSaves, activeNote?.isHidden, notify]);

  const handleConfirmDeleteNote = useCallback(async () => {
    if (!deletingNote) return;
    setDeletingNoteBusy(true);
    const id = deletingNote.id;

    const pending = pendingSavesRef.current.get(id);
    if (pending?.timer) clearTimeout(pending.timer);
    pendingSavesRef.current.delete(id);

    try {
      await api.notes.remove(id);
      if (deletingNote.isHidden) {
        setHiddenNotes((prev) => prev.filter((n) => n.id !== id));
      } else {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }
      setTrashCount((c) => c + 1);
      if (activeNoteId === id) {
        const fallback = visibleNotes.find((n) => n.id !== id) ?? null;
        setActiveNoteId(fallback?.id ?? null);
        if (!fallback) setMobilePane('list');
      }
      setDeletingNote(null);
      notify('Moved to Trash (recoverable for 30 days).', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) handleUnauthorized();
      else notify(err instanceof Error ? err.message : 'Could not delete note.', 'error');
    } finally {
      setDeletingNoteBusy(false);
    }
  }, [deletingNote, activeNoteId, visibleNotes, handleUnauthorized, notify]);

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

  const handleReorderPages = useCallback(
    async (orderedIds: string[]) => {
      const byId = new Map(pages.map((p) => [p.id, p]));
      const reordered = orderedIds
        .map((id, idx) => {
          const p = byId.get(id);
          return p ? { ...p, sortOrder: idx } : null;
        })
        .filter((p): p is Page => Boolean(p));

      setPages(reordered);
      try {
        await api.pages.reorder(orderedIds);
      } catch {
        notify('Could not save page order.', 'error');
        void loadWorkspace();
      }
    },
    [pages, loadWorkspace, notify]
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
        setNotes((prev) =>
          moveToPageId
            ? prev.map((n) => (n.pageId === deletedId ? { ...n, pageId: moveToPageId } : n))
            : prev.filter((n) => n.pageId !== deletedId)
        );
        setTrashCount((c) => c + 1);
        if (moveToPageId) {
          setView({ kind: 'page', pageId: moveToPageId });
          notify('Notes moved and page moved to Trash.', 'success');
        } else {
          if (view.kind === 'page' && view.pageId === deletedId) {
            setView({ kind: 'all' });
          }
          if (activeNote && activeNote.pageId === deletedId) {
            setActiveNoteId(null);
          }
          notify(`Moved “${deletingPage.title}” to Trash.`, 'success');
        }
        setDeletingPage(null);
        void loadTrashCount();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) handleUnauthorized();
        else notify(err instanceof Error ? err.message : 'Could not delete page.', 'error');
      } finally {
        setDeletingPageBusy(false);
      }
    },
    [deletingPage, view, activeNote, flushAllSaves, loadTrashCount, handleUnauthorized, notify]
  );

  const handleSendBannerVerify = async () => {
    setSendingVerify(true);
    try {
      const res = await api.auth.sendVerification();
      if (res.delivered) {
        notify('Verification email sent! Check your inbox.', 'success');
      } else {
        notify('Add RESEND_API_KEY in Render to send verification emails.', 'default');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send email.', 'error');
    } finally {
      setSendingVerify(false);
    }
  };

  const toggleSidebar = useCallback(() => {
    if (focusMode) {
      // Coming out of focus mode with the sidebar button shows Notes List + Editor (sidebar open/closed flipped)
      setFocusMode(false);
      setSidebarCollapsed(false);
      try {
        localStorage.setItem('folio-sidebar-collapsed', 'false');
      } catch {}
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('folio-sidebar-collapsed', String(next));
      } catch {}
      return next;
    });
  }, [focusMode]);

  const handleSignOut = useCallback(async () => {
    await flushAllSaves();
    try {
      await api.auth.logout();
    } catch {
      // Clear local state regardless
    }
    setAccountOpen(false);
    setUser(null);
    setVaultUnlocked(false);
    setPages([]);
    setNotes([]);
    setHiddenNotes([]);
    setTags([]);
    setTrashCount(0);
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
    setVaultUnlocked(false);
    setPages([]);
    setNotes([]);
    setHiddenNotes([]);
    setTags([]);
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

      if (mod && key === '\\') {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if (mod && (key === 'k' || key === 'p')) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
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

      if (
        e.key === 'Escape' &&
        focusMode &&
        !paletteOpen &&
        !historyOpen &&
        !lockModalNote &&
        !pageModal.open &&
        !deletingPage &&
        !deletingNote &&
        !accountOpen
      ) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    user,
    activeNoteId,
    focusMode,
    paletteOpen,
    historyOpen,
    lockModalNote,
    pageModal.open,
    deletingPage,
    deletingNote,
    accountOpen,
    flushNoteSave,
    handleCreateNote,
    toggleSidebar,
    notify,
  ]);

  if (authLoading) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        <div className="flex flex-col items-center gap-3">
          <FolioLogo className="h-9 w-9 animate-pulse" />
          <span className="font-serif-editorial text-lg" style={{ color: 'var(--ink-muted)' }}>
            Folio
          </span>
        </div>
      </div>
    );
  }

  if (!user || resetToken) {
    return (
      <>
        <AuthScreen
          isDark={isDark}
          resetToken={resetToken}
          onClearResetToken={() => {
            setResetToken(null);
            const params = new URLSearchParams(window.location.search);
            params.delete('reset');
            const next = params.toString();
            window.history.replaceState(
              {},
              '',
              `${window.location.pathname}${next ? `?${next}` : ''}`
            );
          }}
          onToggleTheme={toggleTheme}
          onAuthenticated={(signedInUser, isNew, configured) => {
            setUser(signedInUser);
            if (configured !== undefined) setEmailConfigured(configured);
            setVaultUnlocked(false);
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

  const showVerifyBanner =
    !user.emailVerified && emailConfigured && !verifyBannerDismissed;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg)' }}>
      {/* Offline banner */}
      {!isOnline && (
        <div
          className="flex shrink-0 items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--danger)', color: '#fff' }}
        >
          <WifiOff className="h-3.5 w-3.5" />
          You&apos;re offline — edits stay queued and will sync automatically when reconnected.
        </div>
      )}

      {/* Email verification nudge (only when email delivery is configured) */}
      {showVerifyBanner && (
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        >
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>
              Verify <strong>{user.email}</strong> to enable password resets.
            </span>
            <button
              type="button"
              onClick={() => void handleSendBannerVerify()}
              disabled={sendingVerify}
              className="font-semibold underline hover:opacity-80 disabled:opacity-60"
              style={{ color: 'var(--accent)' }}
            >
              {sendingVerify ? 'Sending…' : 'Resend link'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setVerifyBannerDismissed(true)}
            aria-label="Dismiss banner"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 3-pane workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && (
          <Sidebar
            user={user}
            pages={pagesWithCounts}
            tags={tagsWithCounts}
            totalNotesCount={notes.length}
            pinnedNotesCount={pinnedCount}
            trashCount={trashCount}
            vaultUnlocked={vaultUnlocked}
            view={view}
            searchQuery={searchQuery}
            isDark={isDark}
            desktopHidden={sidebarCollapsed}
            mobileOpen={mobileSidebarOpen}
            searchInputRef={searchInputRef}
            onCloseMobile={() => setMobileSidebarOpen(false)}
            onSelectView={handleSelectView}
            onSearchChange={(q) => {
              setSearchQuery(q);
              if (q.trim()) setMobilePane('list');
            }}
            onOpenPalette={() => setPaletteOpen(true)}
            onCreatePage={() =>
              setPageModal({ open: true, mode: 'create', page: null })
            }
            onEditPage={(page) =>
              setPageModal({ open: true, mode: 'edit', page })
            }
            onDeletePage={(page) => setDeletingPage(page)}
            onReorderPages={(ids) => void handleReorderPages(ids)}
            onDropNoteOnPage={(noteId, pageId) => void handleMoveNoteToPage(noteId, pageId)}
            onCreateTag={async (name) => {
              await handleCreateTag(name);
            }}
            onDeleteTag={(t) => void handleDeleteTag(t)}
            onToggleTheme={toggleTheme}
            onOpenAccount={() => setAccountOpen(true)}
          />
        )}

        {/* Trash View */}
        {view.kind === 'trash' && !searchQuery.trim() ? (
          <TrashView
            isDark={isDark}
            sidebarCollapsed={sidebarCollapsed}
            onOpenSidebar={() => setMobileSidebarOpen(true)}
            onToggleSidebar={toggleSidebar}
            onChanged={() => {
              void loadWorkspace();
              if (vaultUnlocked) void loadHiddenNotes();
            }}
            onNotify={notify}
          />
        ) : view.kind === 'hidden' && !searchQuery.trim() && !vaultUnlocked ? (
          <VaultGate
            hasPasskey={user.hasVaultPasskey}
            sidebarCollapsed={sidebarCollapsed}
            onOpenSidebar={() => setMobileSidebarOpen(true)}
            onToggleSidebar={toggleSidebar}
            onUnlocked={(hasPasskeyNow) => {
              setUser((u) => (u ? { ...u, hasVaultPasskey: hasPasskeyNow } : u));
              setVaultUnlocked(true);
              void loadHiddenNotes();
            }}
          />
        ) : (
          <>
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
                  currentTag={currentTag}
                  view={view}
                  searchQuery={searchQuery}
                  sort={sort}
                  isDark={isDark}
                  canCreateNote={pages.length > 0}
                  onOpenSidebar={() => setMobileSidebarOpen(true)}
                  onSelectNote={handleSelectNote}
                  onCreateNote={() => void handleCreateNote()}
                  onTogglePin={(n) => void handleTogglePin(n)}
                  onDeleteNote={(n) => setDeletingNote(n)}
                  onEditPage={(page) =>
                    setPageModal({ open: true, mode: 'edit', page })
                  }
                  onDeletePage={(page) => setDeletingPage(page)}
                  onLockVault={() => void handleLockVault()}
                  onSortChange={setSort}
                  onClearSearch={() => setSearchQuery('')}
                />
              </div>
            )}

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
                  allTags={tagsWithCounts}
                  saveState={saveState}
                  isDark={isDark}
                  sidebarCollapsed={sidebarCollapsed}
                  focusMode={focusMode}
                  canCreateNote={pages.length > 0}
                  titleInputRef={titleInputRef}
                  onChangeTitle={handleChangeTitle}
                  onChangeContent={handleChangeContent}
                  onChangeTags={(ids) => void handleChangeTags(ids)}
                  onCreateTag={handleCreateTag}
                  onMoveToPage={(pid) =>
                    activeNote && void handleMoveNoteToPage(activeNote.id, pid)
                  }
                  onTogglePin={() => activeNote && void handleTogglePin(activeNote)}
                  onToggleHidden={() => void handleToggleHidden()}
                  onOpenLockModal={() => activeNote && setLockModalNote(activeNote)}
                  onLockNoteNow={() => void handleLockNoteNow()}
                  onNoteUnlocked={(unlocked) => updateNoteInState(unlocked)}
                  onOpenHistory={() => setHistoryOpen(true)}
                  onDeleteNote={() => activeNote && setDeletingNote(activeNote)}
                  onRetrySave={() => activeNote && void flushNoteSave(activeNote.id)}
                  onToggleSidebar={toggleSidebar}
                  onToggleFocusMode={() => setFocusMode((v) => !v)}
                  onBackToList={() => {
                    if (activeNoteId) void flushNoteSave(activeNoteId);
                    setMobilePane('list');
                  }}
                  onCreateNote={() => void handleCreateNote()}
                  onCreatePage={() =>
                    setPageModal({ open: true, mode: 'create', page: null })
                  }
                  onNotify={notify}
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* Modals & Drawers */}
      <CommandPalette
        open={paletteOpen}
        notes={notes}
        pages={pagesWithCounts}
        tags={tagsWithCounts}
        isDark={isDark}
        onClose={() => setPaletteOpen(false)}
        onSelectNote={(nid) => {
          setView({ kind: 'all' });
          setSearchQuery('');
          handleSelectNote(nid);
        }}
        onSelectView={handleSelectView}
        onCreateNote={() => void handleCreateNote()}
        onCreatePage={() =>
          setPageModal({ open: true, mode: 'create', page: null })
        }
        onToggleTheme={toggleTheme}
        onToggleFocus={() => setFocusMode((v) => !v)}
      />

      <VersionHistoryDrawer
        open={historyOpen}
        noteId={activeNote?.id ?? null}
        onClose={() => setHistoryOpen(false)}
        onRestored={(restored) => updateNoteInState(restored)}
        onNotify={notify}
      />

      <NoteLockModal
        open={Boolean(lockModalNote)}
        noteId={lockModalNote?.id ?? null}
        hasPassword={Boolean(lockModalNote?.hasPassword)}
        onUpdated={(hasPasswordNow) => {
          if (!lockModalNote) return;
          const apply = (list: Note[]) =>
            list.map((n) =>
              n.id === lockModalNote.id
                ? { ...n, hasPassword: hasPasswordNow, isLocked: false }
                : n
            );
          setNotes(apply);
          setHiddenNotes(apply);
          notify(
            hasPasswordNow ? 'Note password saved.' : 'Password protection removed.',
            'success'
          );
        }}
        onClose={() => setLockModalNote(null)}
      />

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
        title={`Move “${deletingNote?.title.trim() || 'Untitled note'}” to Trash?`}
        description="You can restore this note from Trash anytime within the next 30 days."
        confirmLabel="Move to Trash"
        loading={deletingNoteBusy}
        onConfirm={handleConfirmDeleteNote}
        onCancel={() => !deletingNoteBusy && setDeletingNote(null)}
      />

      <AccountModal
        open={accountOpen}
        user={user}
        totalPages={pages.length}
        totalNotes={notes.length}
        emailConfigured={emailConfigured}
        canInstallPwa={Boolean(deferredInstallPrompt)}
        onInstallPwa={() => void handleInstallPwa()}
        onUserUpdated={setUser}
        onImported={() => void loadWorkspace()}
        onSignOut={() => void handleSignOut()}
        onAccountDeleted={handleAccountDeleted}
        onNotify={notify}
        onClose={() => setAccountOpen(false)}
      />

      {/* Native-feeling Mobile Bottom Navigation Bar (hidden while typing in editor) */}
      {(mobilePane === 'list' ||
        view.kind === 'trash' ||
        (view.kind === 'hidden' && !vaultUnlocked)) &&
        !focusMode && (
          <MobileNav
            view={view}
            sidebarOpen={mobileSidebarOpen}
            canCreateNote={pages.length > 0}
            onSelectAllNotes={() => handleSelectView({ kind: 'all' })}
            onOpenPages={() => setMobileSidebarOpen(true)}
            onCreateNote={() => void handleCreateNote()}
            onOpenSearch={() => setPaletteOpen(true)}
            onOpenAccount={() => setAccountOpen(true)}
          />
        )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
