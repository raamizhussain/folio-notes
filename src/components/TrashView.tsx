import { useEffect, useState } from 'react';
import {
  EyeOff,
  Loader2,
  Lock,
  Menu,
  PanelLeftOpen,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { getPageColor } from '../lib/constants';
import { formatRelativeTime } from '../lib/format';
import { PageIconGlyph } from './Icons';
import { ConfirmModal } from './ConfirmModal';
import type { TrashedNote, TrashedPage } from '../types';

function daysRemaining(deletedAt: string): number {
  const elapsed = Date.now() - new Date(deletedAt).getTime();
  const left = 30 - Math.floor(elapsed / (24 * 60 * 60 * 1000));
  return Math.max(0, left);
}

export function TrashView({
  isDark,
  sidebarCollapsed = false,
  onOpenSidebar,
  onToggleSidebar,
  onChanged,
  onNotify,
}: {
  isDark: boolean;
  sidebarCollapsed?: boolean;
  onOpenSidebar: () => void;
  onToggleSidebar?: () => void;
  onChanged: () => void;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [pages, setPages] = useState<TrashedPage[]>([]);
  const [notes, setNotes] = useState<TrashedNote[]>([]);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [permDeleteItem, setPermDeleteItem] = useState<{
    kind: 'page' | 'note';
    id: string;
    label: string;
  } | null>(null);

  const loadTrash = async () => {
    setLoading(true);
    try {
      const data = await api.trash.list();
      setPages(data.pages);
      setNotes(data.notes);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not load Trash.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTrash();
  }, []);

  const handleRestorePage = async (page: TrashedPage) => {
    try {
      await api.trash.restorePage(page.id);
      setPages((prev) => prev.filter((p) => p.id !== page.id));
      setNotes((prev) => prev.filter((n) => n.pageId !== page.id));
      onChanged();
      onNotify(`Restored page “${page.title}”.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  const handleRestoreNote = async (note: TrashedNote) => {
    try {
      await api.trash.restoreNote(note.id);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      if (note.pageDeleted) {
        setPages((prev) => prev.filter((p) => p.id !== note.pageId));
      }
      onChanged();
      onNotify(`Restored “${note.title.trim() || 'Untitled note'}”.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  const handlePermanentDelete = async () => {
    if (!permDeleteItem) return;
    setBusy(true);
    try {
      if (permDeleteItem.kind === 'page') {
        await api.trash.deletePage(permDeleteItem.id);
        setPages((prev) => prev.filter((p) => p.id !== permDeleteItem.id));
        setNotes((prev) => prev.filter((n) => n.pageId !== permDeleteItem.id));
      } else {
        await api.trash.deleteNote(permDeleteItem.id);
        setNotes((prev) => prev.filter((n) => n.id !== permDeleteItem.id));
      }
      setPermDeleteItem(null);
      onChanged();
      onNotify('Permanently deleted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEmptyTrash = async () => {
    setBusy(true);
    try {
      await api.trash.empty();
      setPages([]);
      setNotes([]);
      setConfirmEmpty(false);
      onChanged();
      onNotify('Trash emptied.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to empty trash.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const isEmpty = pages.length === 0 && notes.length === 0;

  return (
    <main
      className="flex h-full min-w-0 flex-1 flex-col"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <header
        className="pt-safe flex min-h-14 shrink-0 items-center justify-between gap-2 border-b px-3.5 sm:px-6"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex min-w-0 items-center gap-2 py-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] lg:hidden"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          {sidebarCollapsed && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] lg:flex"
              style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
              title="Show pages sidebar (⌘\)"
              aria-label="Show pages sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <Trash2 className="h-4.5 w-4.5 shrink-0" style={{ color: 'var(--ink-muted)' }} />
          <div className="min-w-0">
            <h1
              className="font-serif-editorial text-xl leading-tight font-medium"
              style={{ color: 'var(--ink)' }}
            >
              Trash
            </h1>
            <p className="text-[11px] sm:hidden" style={{ color: 'var(--ink-muted)' }}>
              Auto-deletes after 30 days
            </p>
          </div>
          <span className="hidden text-xs sm:inline" style={{ color: 'var(--ink-muted)' }}>
            · Items auto-delete after 30 days
          </span>
        </div>

        {!isEmpty && (
          <button
            type="button"
            onClick={() => setConfirmEmpty(true)}
            className="shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--danger-soft)]"
            style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
          >
            Empty Trash
          </button>
        )}
      </header>

      <div className="folio-scroll flex-1 overflow-y-auto px-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-6 sm:px-10 sm:py-8 md:pb-8">
        <div className="mx-auto max-w-3xl">
          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--ink-muted)' }} />
            </div>
          ) : isEmpty ? (
            <div className="py-24 text-center">
              <div
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--ink-muted)' }}
              >
                <Trash2 className="h-5 w-5" />
              </div>
              <p className="font-serif-editorial text-xl" style={{ color: 'var(--ink)' }}>
                Trash is empty
              </p>
              <p className="mt-1 text-sm" style={{ color: 'var(--ink-muted)' }}>
                Deleted pages and notes stay here for 30 days so you can restore them anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {pages.length > 0 && (
                <div>
                  <h2
                    className="mb-3 text-xs font-semibold tracking-wider uppercase"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Pages ({pages.length})
                  </h2>
                  <div className="space-y-2">
                    {pages.map((p) => {
                      const pal = getPageColor(p.color, isDark);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 rounded-xl border p-3.5"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border)',
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                              style={{ backgroundColor: pal.softBg, color: pal.text }}
                            >
                              <PageIconGlyph icon={p.icon} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium" style={{ color: 'var(--ink)' }}>
                                {p.title}
                              </p>
                              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                                Deleted {formatRelativeTime(p.deletedAt)} · {daysRemaining(p.deletedAt)}d left
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRestorePage(p)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                              style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPermDeleteItem({
                                  kind: 'page',
                                  id: p.id,
                                  label: p.title,
                                })
                              }
                              className="rounded-lg p-1.5 hover:bg-[var(--danger-soft)]"
                              style={{ color: 'var(--danger)' }}
                              title="Delete forever"
                              aria-label="Delete page forever"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {notes.length > 0 && (
                <div>
                  <h2
                    className="mb-3 text-xs font-semibold tracking-wider uppercase"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Notes ({notes.length})
                  </h2>
                  <div className="space-y-2">
                    {notes.map((n) => (
                      <div
                        key={n.id}
                        className="flex items-center justify-between gap-3 rounded-xl border p-3.5"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {n.isHidden && (
                              <EyeOff className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                            )}
                            {n.hasPassword && (
                              <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            )}
                            <p className="truncate text-sm font-medium" style={{ color: 'var(--ink)' }}>
                              {n.title.trim() || 'Untitled note'}
                            </p>
                          </div>
                          {n.preview && (
                            <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--ink-muted)' }}>
                              {n.preview}
                            </p>
                          )}
                          <p className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            From “{n.pageTitle}” · Deleted {formatRelativeTime(n.deletedAt)} · {daysRemaining(n.deletedAt)}d left
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleRestoreNote(n)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPermDeleteItem({
                                kind: 'note',
                                id: n.id,
                                label: n.title.trim() || 'Untitled note',
                              })
                            }
                            className="rounded-lg p-1.5 hover:bg-[var(--danger-soft)]"
                            style={{ color: 'var(--danger)' }}
                            title="Delete forever"
                            aria-label="Delete note forever"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(permDeleteItem)}
        title={`Delete “${permDeleteItem?.label ?? ''}” permanently?`}
        description="This action cannot be undone and the item cannot be recovered."
        confirmLabel="Delete forever"
        loading={busy}
        onConfirm={handlePermanentDelete}
        onCancel={() => !busy && setPermDeleteItem(null)}
      />

      <ConfirmModal
        open={confirmEmpty}
        title="Empty Trash permanently?"
        description="All pages and notes in Trash will be permanently deleted. This cannot be undone."
        confirmLabel="Empty Trash"
        loading={busy}
        onConfirm={handleEmptyTrash}
        onCancel={() => !busy && setConfirmEmpty(false)}
      />
    </main>
  );
}
