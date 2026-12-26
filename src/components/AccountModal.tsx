import React, { useEffect, useState } from 'react';
import { Download, Loader2, LogOut, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { api } from '../lib/api';
import { getInitials } from '../lib/format';
import type { User } from '../types';

export function AccountModal({
  open,
  user,
  totalPages,
  totalNotes,
  onUserUpdated,
  onSignOut,
  onAccountDeleted,
  onNotify,
  onClose,
}: {
  open: boolean;
  user: User;
  totalPages: number;
  totalNotes: number;
  onUserUpdated: (user: User) => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error') => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(user.name);
    setShowPassword(false);
    setCurrentPassword('');
    setNewPassword('');
    setPasswordError('');
    setShowDelete(false);
    setDeletePassword('');
    setDeleteError('');
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === user.name) return;
    setSavingName(true);
    try {
      const { user: updated } = await api.auth.updateProfile(trimmed);
      onUserUpdated(updated);
      onNotify('Display name updated.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not update name.',
        'error'
      );
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setShowPassword(false);
      onNotify('Password updated. Other sessions were signed out.', 'success');
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Could not update password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    if (!deletePassword) {
      setDeleteError('Please enter your password to confirm.');
      return;
    }
    setDeletingAccount(true);
    try {
      await api.auth.deleteAccount(deletePassword);
      onAccountDeleted();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not delete account.'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div
        className="animate-scale-in folio-scroll max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border p-6"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="flex items-center justify-between">
          <h2
            id="account-modal-title"
            className="font-serif-editorial text-2xl font-medium"
            style={{ color: 'var(--ink)' }}
          >
            Account
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Profile summary */}
        <div
          className="mt-5 flex items-center gap-3.5 rounded-xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" style={{ color: 'var(--ink)' }}>
              {user.name}
            </p>
            <p className="truncate text-xs" style={{ color: 'var(--ink-muted)' }}>
              {user.email}
            </p>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {totalPages} {totalPages === 1 ? 'page' : 'pages'} · {totalNotes}{' '}
              {totalNotes === 1 ? 'note' : 'notes'} synced
            </p>
          </div>
        </div>

        {/* Edit display name */}
        <form onSubmit={handleSaveName} className="mt-5">
          <label
            htmlFor="account-name-input"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase"
            style={{ color: 'var(--ink-muted)' }}
          >
            <UserIcon className="h-3.5 w-3.5" />
            Display name
          </label>
          <div className="flex gap-2">
            <input
              id="account-name-input"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 flex-1 rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="submit"
              disabled={savingName || !name.trim() || name.trim() === user.name}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium transition-opacity disabled:opacity-45"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-ink)',
              }}
            >
              {savingName && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </button>
          </div>
        </form>

        {/* Export backup */}
        <div
          className="mt-5 border-t pt-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <a
            href="/api/auth/export"
            className="flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <span className="flex items-center gap-2">
              <Download className="h-4 w-4" style={{ color: 'var(--ink-muted)' }} />
              Export all notes (JSON backup)
            </span>
          </a>
        </div>

        {/* Security / Password */}
        <div
          className="mt-4 border-t pt-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl px-1 py-1.5 text-sm font-medium transition-colors hover:opacity-80"
            style={{ color: 'var(--ink)' }}
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" style={{ color: 'var(--ink-muted)' }} />
              Change password
            </span>
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {showPassword ? 'Hide' : 'Update'}
            </span>
          </button>

          {showPassword && (
            <form onSubmit={handleChangePassword} className="mt-3 space-y-2.5">
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="New password (min. 8 characters)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              {passwordError && (
                <p className="text-xs" style={{ color: 'var(--danger)' }}>
                  {passwordError}
                </p>
              )}
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium transition-opacity disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-ink)',
                }}
              >
                {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Update password
              </button>
            </form>
          )}
        </div>

        {/* Sign out & danger zone */}
        <div
          className="mt-5 flex flex-col gap-2 border-t pt-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>

          {!showDelete ? (
            <button
              type="button"
              onClick={() => setShowDelete(true)}
              className="mt-1 text-center text-xs transition-opacity hover:opacity-80"
              style={{ color: 'var(--ink-muted)' }}
            >
              Delete account permanently
            </button>
          ) : (
            <form
              onSubmit={handleDeleteAccount}
              className="mt-2 space-y-2.5 rounded-xl border p-3.5"
              style={{
                borderColor: 'var(--danger)',
                backgroundColor: 'var(--danger-soft)',
              }}
            >
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink)' }}>
                This permanently deletes your account, all pages, and all notes.
                Enter your password to confirm.
              </p>
              <input
                type="password"
                autoComplete="current-password"
                placeholder="Confirm password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                className="h-9 w-full rounded-lg border px-3 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              {deleteError && (
                <p className="text-xs" style={{ color: 'var(--danger)' }}>
                  {deleteError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDelete(false);
                    setDeletePassword('');
                    setDeleteError('');
                  }}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                  style={{ backgroundColor: 'var(--danger)' }}
                >
                  {deletingAccount && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  Delete forever
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
