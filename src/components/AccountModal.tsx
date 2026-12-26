import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Smartphone,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatRelativeTime, getInitials } from '../lib/format';
import type { SessionInfo, User } from '../types';

export function AccountModal({
  open,
  user,
  totalPages,
  totalNotes,
  emailConfigured,
  canInstallPwa,
  onInstallPwa,
  onUserUpdated,
  onImported,
  onSignOut,
  onAccountDeleted,
  onNotify,
  onClose,
}: {
  open: boolean;
  user: User;
  totalPages: number;
  totalNotes: number;
  emailConfigured: boolean;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onUserUpdated: (user: User) => void;
  onImported: () => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error') => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const [showVaultPasskey, setShowVaultPasskey] = useState(false);
  const [oldPasskey, setOldPasskey] = useState('');
  const [newPasskey, setNewPasskey] = useState('');
  const [savingPasskey, setSavingPasskey] = useState(false);
  const [passkeyError, setPasskeyError] = useState('');

  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showDelete, setShowDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const { sessions: list } = await api.auth.listSessions();
      setSessions(list);
    } catch {
      // Ignore quietly
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setName(user.name);
    setShowPassword(false);
    setCurrentPassword('');
    setNewPassword('');
    setPasswordError('');
    setShowVaultPasskey(false);
    setOldPasskey('');
    setNewPasskey('');
    setPasskeyError('');
    setShowDelete(false);
    setDeletePassword('');
    setDeleteError('');
    void loadSessions();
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

  const handleSendVerification = async () => {
    setSendingVerify(true);
    try {
      const res = await api.auth.sendVerification();
      if (res.alreadyVerified) {
        onUserUpdated({ ...user, emailVerified: true });
        onNotify('Your email is already verified.', 'success');
      } else if (res.delivered) {
        onNotify('Verification link sent to your email!', 'success');
      } else {
        onNotify(
          'Verification link created. (Configure RESEND_API_KEY in Render to deliver emails.)',
          'default'
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not send verification email.',
        'error'
      );
    } finally {
      setSendingVerify(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    try {
      const res = await api.auth.revokeSession(id);
      if (res.revokedCurrent) {
        onSignOut();
      } else {
        setSessions((prev) => prev.filter((s) => s.id !== id));
        onNotify('Session signed out.', 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not revoke session.', 'error');
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingOthers(true);
    try {
      await api.auth.revokeOtherSessions();
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      onNotify('Signed out of all other devices.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to revoke sessions.', 'error');
    } finally {
      setRevokingOthers(false);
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
      await loadSessions();
      onNotify('Password updated. Other sessions were signed out.', 'success');
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Could not update password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveVaultPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasskeyError('');
    if (newPasskey.length < 4) {
      setPasskeyError('Passkey must be at least 4 characters.');
      return;
    }
    setSavingPasskey(true);
    try {
      await api.auth.vaultSetup(
        newPasskey,
        user.hasVaultPasskey ? oldPasskey : undefined
      );
      setOldPasskey('');
      setNewPasskey('');
      setShowVaultPasskey(false);
      onUserUpdated({ ...user, hasVaultPasskey: true });
      onNotify('Hidden Vault passkey updated.', 'success');
    } catch (err) {
      setPasskeyError(
        err instanceof Error ? err.message : 'Could not update vault passkey.'
      );
    } finally {
      setSavingPasskey(false);
    }
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImporting(true);
    try {
      let totalImportedPages = 0;
      let totalImportedNotes = 0;

      const jsonFiles = files.filter((f) => f.name.toLowerCase().endsWith('.json'));
      const mdFiles = files.filter(
        (f) =>
          f.name.toLowerCase().endsWith('.md') ||
          f.name.toLowerCase().endsWith('.txt')
      );

      for (const jf of jsonFiles) {
        const text = await jf.text();
        const parsed = JSON.parse(text);
        const res = await api.importBackup({
          pages: Array.isArray(parsed.pages) ? parsed.pages : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        });
        totalImportedPages += res.importedPages;
        totalImportedNotes += res.importedNotes;
      }

      if (mdFiles.length > 0) {
        const notes = await Promise.all(
          mdFiles.map(async (f) => {
            const content = await f.text();
            const headingMatch = content.match(/^#\s+(.+)$/m);
            const fallbackTitle = f.name.replace(/\.(md|txt)$/i, '');
            const title = (headingMatch?.[1] || fallbackTitle).trim().slice(0, 200);
            return { title, content };
          })
        );
        const res = await api.importBackup({
          pages: [{ title: 'Imported', icon: 'file-text', color: 'slate' }],
          notes,
        });
        totalImportedPages += res.importedPages;
        totalImportedNotes += res.importedNotes;
      }

      onImported();
      onNotify(
        `Imported ${totalImportedNotes} ${totalImportedNotes === 1 ? 'note' : 'notes'} across ${totalImportedPages} ${totalImportedPages === 1 ? 'page' : 'pages'}.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not import file. Check format.',
        'error'
      );
    } finally {
      setImporting(false);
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

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;
  const isIosSafari =
    typeof navigator !== 'undefined' &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent) &&
    !(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div
        className="animate-sheet-up folio-scroll max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-b-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-h-[88vh] sm:rounded-2xl sm:border-b sm:pb-6"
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
            Account & Security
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
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" style={{ color: 'var(--ink)' }}>
              {user.name}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-xs" style={{ color: 'var(--ink-muted)' }}>
                {user.email}
              </p>
              {user.emailVerified ? (
                <span
                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  Verified
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSendVerification()}
                  disabled={sendingVerify}
                  className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
                >
                  <Mail className="h-2.5 w-2.5" />
                  {sendingVerify ? 'Sending…' : 'Verify email'}
                </button>
              )}
            </div>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {totalPages} {totalPages === 1 ? 'page' : 'pages'} · {totalNotes}{' '}
              {totalNotes === 1 ? 'note' : 'notes'} synced
            </p>
          </div>
        </div>

        {!user.emailVerified && !emailConfigured && (
          <p className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Tip: Add <code>RESEND_API_KEY</code> in Render environment variables to enable live email verification &amp; password reset delivery.
          </p>
        )}

        {/* Display name */}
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
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              {savingName && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </button>
          </div>
        </form>

        {/* Backup / Export / Import / PWA */}
        <div
          className="mt-5 grid gap-2 border-t pt-5 sm:grid-cols-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <a
            href="/api/auth/export"
            className="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            <Download className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
            Export JSON backup
          </a>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-60"
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
            )}
            Import JSON / Markdown
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".json,.md,.txt,application/json,text/markdown,text/plain"
            className="hidden"
            onChange={handleImportFiles}
          />
        </div>

        {canInstallPwa && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Install Folio as an App
          </button>
        )}

        {!canInstallPwa && isIosSafari && (
          <div
            className="mt-2.5 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11.5px] leading-relaxed"
            style={{
              backgroundColor: 'var(--bg)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-secondary)',
            }}
          >
            <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>
              Install on iPhone/iPad: tap <strong>Share</strong> in Safari, then choose{' '}
              <strong>Add to Home Screen</strong>.
            </span>
          </div>
        )}

        {/* Active Sessions */}
        <div
          className="mt-5 border-t pt-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span
              className="flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              <Laptop className="h-3.5 w-3.5" />
              Active sessions ({sessions.length})
            </span>
            {otherSessionsCount > 0 && (
              <button
                type="button"
                onClick={() => void handleRevokeOthers()}
                disabled={revokingOthers}
                className="text-xs font-medium hover:underline disabled:opacity-60"
                style={{ color: 'var(--danger)' }}
              >
                {revokingOthers ? 'Signing out…' : 'Sign out all other devices'}
              </button>
            )}
          </div>

          {loadingSessions ? (
            <div className="py-3 text-center">
              <Loader2 className="mx-auto h-4 w-4 animate-spin" style={{ color: 'var(--ink-muted)' }} />
            </div>
          ) : (
            <div className="space-y-1.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink)' }}>
                      <span className="truncate">{s.deviceLabel}</span>
                      {s.isCurrent && (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10px]"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          This device
                        </span>
                      )}
                    </div>
                    <div style={{ color: 'var(--ink-muted)' }}>
                      Active {formatRelativeTime(s.lastSeenAt)}
                      {s.ipHint ? ` · ${s.ipHint}` : ''}
                    </div>
                  </div>
                  {!s.isCurrent && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeSession(s.id)}
                      className="shrink-0 rounded-lg px-2 py-1 font-medium hover:bg-[var(--danger-soft)]"
                      style={{ color: 'var(--danger)' }}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Vault Passkey */}
        <div
          className="mt-4 border-t pt-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setShowVaultPasskey((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl px-1 py-1.5 text-sm font-medium transition-colors hover:opacity-80"
            style={{ color: 'var(--ink)' }}
          >
            <span className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" style={{ color: 'var(--ink-muted)' }} />
              Hidden Vault passkey
            </span>
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {showVaultPasskey ? 'Hide' : user.hasVaultPasskey ? 'Change' : 'Set up'}
            </span>
          </button>

          {showVaultPasskey && (
            <form onSubmit={handleSaveVaultPasskey} className="mt-3 space-y-2.5">
              {user.hasVaultPasskey && (
                <input
                  type="password"
                  placeholder="Current vault passkey"
                  value={oldPasskey}
                  onChange={(e) => setOldPasskey(e.target.value)}
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              )}
              <input
                type="password"
                placeholder="New passkey (min. 4 characters)"
                value={newPasskey}
                onChange={(e) => setNewPasskey(e.target.value)}
                className="h-10 w-full rounded-xl border px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              {passkeyError && (
                <p className="text-xs" style={{ color: 'var(--danger)' }}>
                  {passkeyError}
                </p>
              )}
              <button
                type="submit"
                disabled={savingPasskey}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                {savingPasskey && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save passkey
              </button>
            </form>
          )}
        </div>

        {/* Account password */}
        <div
          className="mt-3 border-t pt-3"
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
              Change account password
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
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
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
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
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
                This permanently deletes your account, all pages, notes, attachments,
                and version history. Enter your password to confirm.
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
                  {deletingAccount && <Loader2 className="h-3 w-3 animate-spin" />}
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
