import React, { useEffect, useState } from 'react';
import { Loader2, Lock, Unlock, X } from 'lucide-react';
import { api } from '../lib/api';

export function NoteLockModal({
  open,
  noteId,
  hasPassword,
  onUpdated,
  onClose,
}: {
  open: boolean;
  noteId: string | null;
  hasPassword: boolean;
  onUpdated: (hasPasswordNow: boolean) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'set' | 'remove'>('set');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab('set');
    setCurrentPassword('');
    setPassword('');
    setConfirm('');
    setError('');
  }, [open, hasPassword]);

  if (!open || !noteId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (tab === 'remove') {
        if (!currentPassword) {
          setError('Enter the current password to remove protection.');
          setBusy(false);
          return;
        }
        await api.notes.removeLock(noteId, currentPassword);
        onUpdated(false);
        onClose();
      } else {
        if (password.length < 4) {
          setError('Password must be at least 4 characters.');
          setBusy(false);
          return;
        }
        if (password !== confirm) {
          setError('Passwords do not match.');
          setBusy(false);
          return;
        }
        await api.notes.setLock(
          noteId,
          password,
          hasPassword ? currentPassword : undefined
        );
        onUpdated(true);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Note password protection"
    >
      <div
        className="animate-sheet-up w-full max-w-sm rounded-t-3xl border border-b-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:border-b sm:pb-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
            <h2 className="font-serif-editorial text-xl font-medium" style={{ color: 'var(--ink)' }}>
              {hasPassword ? 'Note password' : 'Lock this note'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasPassword && (
          <div
            className="mt-4 grid grid-cols-2 rounded-xl border p-1"
            style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => {
                setTab('set');
                setError('');
              }}
              className="rounded-lg py-1.5 text-xs font-medium"
              style={{
                backgroundColor: tab === 'set' ? 'var(--bg-elevated)' : 'transparent',
                color: tab === 'set' ? 'var(--ink)' : 'var(--ink-muted)',
              }}
            >
              Change password
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('remove');
                setError('');
              }}
              className="rounded-lg py-1.5 text-xs font-medium"
              style={{
                backgroundColor: tab === 'remove' ? 'var(--bg-elevated)' : 'transparent',
                color: tab === 'remove' ? 'var(--ink)' : 'var(--ink-muted)',
              }}
            >
              Remove lock
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {hasPassword && (
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current note password"
              className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          )}

          {tab === 'set' && (
            <>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New password (min. 4 chars)"
                className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm password"
                className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </>
          )}

          {!hasPassword && (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Content stays hidden from previews, search, and exports until unlocked with this password. Don&apos;t forget it!
            </p>
          )}

          {error && (
            <p className="text-xs" style={{ color: 'var(--danger)' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium transition-opacity hover:opacity-92 disabled:opacity-60"
            style={{
              backgroundColor: tab === 'remove' ? 'var(--danger)' : 'var(--accent)',
              color: tab === 'remove' ? '#ffffff' : 'var(--accent-ink)',
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === 'remove' ? (
              <>
                <Unlock className="h-4 w-4" />
                Remove password
              </>
            ) : hasPassword ? (
              'Update password'
            ) : (
              'Lock note'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
