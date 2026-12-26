import { useEffect, useState } from 'react';
import { History, Loader2, RotateCcw, Save, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatFullDate, formatRelativeTime, getWordCount } from '../lib/format';
import type { Note, NoteVersion } from '../types';

export function VersionHistoryDrawer({
  open,
  noteId,
  onClose,
  onRestored,
  onNotify,
}: {
  open: boolean;
  noteId: string | null;
  onClose: () => void;
  onRestored: (note: Note) => void;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(false);
  const [savingSnap, setSavingSnap] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [versions, setVersions] = useState<NoteVersion[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadVersions = async () => {
    if (!noteId) return;
    setLoading(true);
    try {
      const { versions: list } = await api.notes.listVersions(noteId);
      setVersions(list);
      setSelectedId(list[0]?.id ?? null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not load version history.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && noteId) {
      void loadVersions();
    }
  }, [open, noteId]);

  if (!open || !noteId) return null;

  const selected = versions.find((v) => v.id === selectedId) ?? null;

  const handleSaveSnapshot = async () => {
    setSavingSnap(true);
    try {
      await api.notes.createVersion(noteId);
      await loadVersions();
      onNotify('Snapshot saved.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not save snapshot.',
        'error'
      );
    } finally {
      setSavingSnap(false);
    }
  };

  const handleRestore = async (versionId: string) => {
    setRestoringId(versionId);
    try {
      const { note } = await api.notes.restoreVersion(noteId, versionId);
      onRestored(note);
      onNotify('Version restored (previous draft saved to history).', 'success');
      onClose();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not restore version.',
        'error'
      );
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Version history"
    >
      <div
        className="animate-slide-in-right pt-safe pb-safe flex h-full w-full max-w-md flex-col border-l shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex h-14 shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <History className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h2 className="font-serif-editorial text-lg font-medium" style={{ color: 'var(--ink)' }}>
              Version history
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSaveSnapshot}
              disabled={savingSnap}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-hover)] disabled:opacity-60"
              style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
            >
              {savingSnap ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              Save snapshot
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Close history"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--ink-muted)' }} />
          </div>
        ) : versions.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <History className="mb-3 h-7 w-7" style={{ color: 'var(--ink-muted)' }} />
            <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
              No snapshots yet
            </p>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Folio automatically captures snapshots as you edit (every couple of minutes), or you can save one manually above.
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              className="folio-scroll max-h-56 shrink-0 space-y-1 overflow-y-auto border-b p-2.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {versions.map((v) => {
                const active = v.id === selectedId;
                const words = getWordCount(`${v.title} ${v.content}`);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedId(v.id)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    <div>
                      <div className="font-medium">{formatFullDate(v.createdAt)}</div>
                      <div style={{ color: 'var(--ink-muted)' }}>
                        {formatRelativeTime(v.createdAt)} · {words} words
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selected && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="folio-scroll flex-1 overflow-y-auto p-5">
                  <h3
                    className="font-serif-editorial text-xl font-medium"
                    style={{ color: 'var(--ink)' }}
                  >
                    {selected.title.trim() || 'Untitled'}
                  </h3>
                  <pre
                    className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {selected.content || '(Empty note)'}
                  </pre>
                </div>

                <div
                  className="border-t p-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => void handleRestore(selected.id)}
                    disabled={restoringId === selected.id}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium transition-opacity hover:opacity-92 disabled:opacity-60"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    {restoringId === selected.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    Restore this version
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
