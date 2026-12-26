import { useEffect, useState } from 'react';
import { Loader2, Trash2, X } from 'lucide-react';
import type { Page } from '../types';

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  destructive = true,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="animate-sheet-up w-full max-w-md rounded-t-3xl border border-b-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:border-b sm:pb-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {destructive && (
              <div
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)',
                }}
              >
                <Trash2 className="h-4 w-4" />
              </div>
            )}
            <div>
              <h2
                id="confirm-modal-title"
                className="font-serif-editorial text-xl font-medium"
                style={{ color: 'var(--ink)' }}
              >
                {title}
              </h2>
              <p
                className="mt-1.5 text-sm leading-relaxed"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg p-1 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-xl border px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-92 disabled:opacity-60"
            style={{
              backgroundColor: destructive ? 'var(--danger)' : 'var(--accent)',
              color: destructive ? '#ffffff' : 'var(--accent-ink)',
            }}
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DeletePageModal({
  page,
  otherPages,
  loading,
  onConfirm,
  onCancel,
}: {
  page: Page | null;
  otherPages: Page[];
  loading: boolean;
  onConfirm: (moveToPageId?: string) => void;
  onCancel: () => void;
}) {
  const [strategy, setStrategy] = useState<'move' | 'delete'>('move');
  const [targetPageId, setTargetPageId] = useState<string>('');

  useEffect(() => {
    if (page) {
      if (otherPages.length > 0) {
        setStrategy('move');
        setTargetPageId(otherPages[0].id);
      } else {
        setStrategy('delete');
        setTargetPageId('');
      }
    }
  }, [page, otherPages]);

  useEffect(() => {
    if (!page) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [page, loading, onCancel]);

  if (!page) return null;

  const hasNotes = page.noteCount > 0;
  const canMove = hasNotes && otherPages.length > 0;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-page-title"
    >
      <div
        className="animate-sheet-up w-full max-w-md rounded-t-3xl border border-b-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:border-b sm:pb-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="delete-page-title"
                className="font-serif-editorial text-xl font-medium"
                style={{ color: 'var(--ink)' }}
              >
                Delete “{page.title}”?
              </h2>
              <p
                className="mt-1.5 text-sm leading-relaxed"
                style={{ color: 'var(--ink-secondary)' }}
              >
                {hasNotes
                  ? `This page contains ${page.noteCount} ${page.noteCount === 1 ? 'note' : 'notes'}. Choose what to do with ${page.noteCount === 1 ? 'it' : 'them'}.`
                  : 'This page is empty and can be safely removed.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg p-1 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canMove && (
          <div className="mt-5 space-y-2.5">
            <label
              className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors"
              style={{
                borderColor:
                  strategy === 'move' ? 'var(--accent)' : 'var(--border)',
                backgroundColor:
                  strategy === 'move' ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <input
                type="radio"
                name="delete-strategy"
                checked={strategy === 'move'}
                onChange={() => setStrategy('move')}
                className="mt-1 accent-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                  Move notes to another page
                </div>
                {strategy === 'move' && (
                  <select
                    value={targetPageId}
                    onChange={(e) => setTargetPageId(e.target.value)}
                    className="mt-2 w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  >
                    {otherPages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </label>

            <label
              className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors"
              style={{
                borderColor:
                  strategy === 'delete' ? 'var(--danger)' : 'var(--border)',
                backgroundColor:
                  strategy === 'delete' ? 'var(--danger-soft)' : 'transparent',
              }}
            >
              <input
                type="radio"
                name="delete-strategy"
                checked={strategy === 'delete'}
                onChange={() => setStrategy('delete')}
                className="mt-1 accent-[var(--danger)]"
              />
              <div className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                Permanently delete page and its {page.noteCount}{' '}
                {page.noteCount === 1 ? 'note' : 'notes'}
              </div>
            </label>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-xl border px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onConfirm(canMove && strategy === 'move' ? targetPageId : undefined)
            }
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-92 disabled:opacity-60"
            style={{ backgroundColor: 'var(--danger)' }}
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {canMove && strategy === 'move' ? 'Move & delete page' : 'Delete page'}
          </button>
        </div>
      </div>
    </div>
  );
}
