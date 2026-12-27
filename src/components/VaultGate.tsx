import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Menu, PanelLeftOpen, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';

export function VaultGate({
  hasPasskey,
  sidebarCollapsed = false,
  onOpenSidebar,
  onToggleSidebar,
  onUnlocked,
}: {
  hasPasskey: boolean;
  sidebarCollapsed?: boolean;
  onOpenSidebar?: () => void;
  onToggleSidebar?: () => void;
  onUnlocked: (hasPasskeyNow: boolean) => void;
}) {
  const [passkey, setPasskey] = useState('');
  const [confirmPasskey, setConfirmPasskey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!hasPasskey) {
      if (passkey.length < 4) {
        setError('Passkey must be at least 4 characters.');
        return;
      }
      if (passkey !== confirmPasskey) {
        setError('Passkeys do not match.');
        return;
      }
      setSubmitting(true);
      try {
        await api.auth.vaultSetup(passkey);
        setPasskey('');
        setConfirmPasskey('');
        onUnlocked(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not set passkey.');
      } finally {
        setSubmitting(false);
      }
    } else {
      if (!passkey) {
        setError('Please enter your vault passkey.');
        return;
      }
      setSubmitting(true);
      try {
        await api.auth.vaultUnlock(passkey);
        setPasskey('');
        onUnlocked(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Incorrect passkey.');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <main
      className="folio-scroll relative flex h-full flex-1 flex-col items-center justify-center overflow-y-auto p-5 pt-16 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pt-6 md:pb-6"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {sidebarCollapsed && onToggleSidebar && (
        <button
          type="button"
          onClick={onToggleSidebar}
          className="absolute left-4 top-3 hidden h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] lg:flex"
          style={{ color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
          title="Show pages sidebar (⌘\)"
          aria-label="Show pages sidebar"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
      )}
      {onOpenSidebar && (
        <div
          className="pt-safe absolute inset-x-0 top-0 flex h-14 items-center gap-2 border-b px-3.5 lg:hidden"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onOpenSidebar}
            className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-serif-editorial text-lg font-medium" style={{ color: 'var(--ink)' }}>
            Hidden Vault
          </span>
        </div>
      )}
      <div
        className="animate-scale-in w-full max-w-sm rounded-2xl border p-7 text-center"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {hasPasskey ? (
            <KeyRound className="h-5 w-5" />
          ) : (
            <EyeOff className="h-5 w-5" />
          )}
        </div>

        <h2
          className="font-serif-editorial text-2xl font-medium"
          style={{ color: 'var(--ink)' }}
        >
          {hasPasskey ? 'Hidden Vault' : 'Create Vault Passkey'}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
          {hasPasskey
            ? 'Enter your passkey to view and manage your hidden notes.'
            : 'Set a personal passkey to lock away private notes. Hidden notes stay out of search, All Notes, and exports.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3 text-left">
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={passkey}
              onChange={(e) => setPasskey(e.target.value)}
              placeholder={hasPasskey ? 'Enter passkey' : 'Choose a passkey (min 4 chars)'}
              autoFocus
              className="h-11 w-full rounded-xl border pl-3.5 pr-10 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-muted)' }}
              aria-label={showKey ? 'Hide passkey' : 'Show passkey'}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {!hasPasskey && (
            <input
              type={showKey ? 'text' : 'password'}
              value={confirmPasskey}
              onChange={(e) => setConfirmPasskey(e.target.value)}
              placeholder="Confirm passkey"
              className="h-11 w-full rounded-xl border px-3.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          )}

          {!hasPasskey && (
            <div
              className="flex items-start gap-2 rounded-xl border p-2.5 text-xs leading-relaxed"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg)',
                color: 'var(--ink-muted)',
              }}
            >
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>Keep this passkey safe — it is hashed securely with scrypt and cannot be viewed later.</span>
            </div>
          )}

          {error && (
            <p className="text-xs" style={{ color: 'var(--danger)' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium transition-opacity hover:opacity-92 disabled:opacity-60"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {hasPasskey ? 'Unlock Vault' : 'Set passkey & open vault'}
          </button>
        </form>
      </div>
    </main>
  );
}
