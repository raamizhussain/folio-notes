import React, { useEffect, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { PAGE_COLOR_OPTIONS, PAGE_ICON_OPTIONS, getPageColor } from '../lib/constants';
import { PageIconGlyph } from './Icons';
import type { Page, PageColor, PageIcon } from '../types';

export function PageModal({
  open,
  mode,
  initialPage,
  isDark,
  onSave,
  onClose,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialPage?: Page | null;
  isDark: boolean;
  onSave: (payload: {
    title: string;
    icon: PageIcon;
    color: PageColor;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<PageIcon>('feather');
  const [color, setColor] = useState<PageColor>('sage');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialPage) {
      setTitle(initialPage.title);
      setIcon(initialPage.icon);
      setColor(initialPage.color);
    } else {
      setTitle('');
      setIcon('file-text');
      setColor('sage');
    }
    setError('');
    setSaving(false);
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => clearTimeout(timer);
  }, [open, mode, initialPage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const selectedPalette = getPageColor(color, isDark);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please give this page a name.');
      inputRef.current?.focus();
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave({ title: trimmed, icon, color });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save page.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-modal-title"
    >
      <div
        className="animate-sheet-up w-full max-w-md rounded-t-3xl border border-b-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:border-b sm:pb-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-center justify-between">
          <h2
            id="page-modal-title"
            className="font-serif-editorial text-2xl font-medium"
            style={{ color: 'var(--ink)' }}
          >
            {mode === 'create' ? 'New page' : 'Edit page'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Live preview + title input */}
          <div>
            <label
              htmlFor="page-title-input"
              className="mb-1.5 block text-xs font-medium tracking-wide uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              Page name
            </label>
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors"
                style={{
                  backgroundColor: selectedPalette.softBg,
                  color: selectedPalette.text,
                }}
              >
                <PageIconGlyph icon={icon} className="h-5 w-5" />
              </div>
              <input
                ref={inputRef}
                id="page-title-input"
                type="text"
                maxLength={60}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g. Daily Journal, Work, Reading…"
                className="h-11 flex-1 rounded-xl border px-3.5 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: error ? 'var(--danger)' : 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>
            {error && (
              <p className="mt-1.5 text-xs" style={{ color: 'var(--danger)' }}>
                {error}
              </p>
            )}
          </div>

          {/* Color picker */}
          <div>
            <span
              className="mb-2 block text-xs font-medium tracking-wide uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              Accent color
            </span>
            <div className="flex flex-wrap gap-2">
              {PAGE_COLOR_OPTIONS.map((c) => {
                const active = c.key === color;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setColor(c.key)}
                    title={c.label}
                    aria-label={c.label}
                    aria-pressed={active}
                    className="flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-105"
                    style={{
                      boxShadow: active
                        ? `0 0 0 2px var(--bg-elevated), 0 0 0 4px ${c.dot}`
                        : 'none',
                    }}
                  >
                    <span
                      className="h-6 w-6 rounded-full"
                      style={{ backgroundColor: c.dot }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Icon picker */}
          <div>
            <span
              className="mb-2 block text-xs font-medium tracking-wide uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              Icon
            </span>
            <div className="grid grid-cols-8 gap-1.5">
              {PAGE_ICON_OPTIONS.map((opt) => {
                const active = opt.key === icon;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setIcon(opt.key)}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={active}
                    className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors"
                    style={{
                      backgroundColor: active
                        ? selectedPalette.softBg
                        : 'transparent',
                      color: active
                        ? selectedPalette.text
                        : 'var(--ink-muted)',
                      border: active
                        ? `1px solid ${selectedPalette.text}40`
                        : '1px solid transparent',
                    }}
                  >
                    <PageIconGlyph icon={opt.key} className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--ink-secondary)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-opacity hover:opacity-92 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-ink)',
              }}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mode === 'create' ? 'Create page' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
