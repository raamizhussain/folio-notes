import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Feather,
  Layers,
  Loader2,
  Moon,
  Sun,
} from 'lucide-react';
import { api } from '../lib/api';
import { FolioLogo } from './Icons';
import type { User } from '../types';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthScreen({
  isDark,
  resetToken,
  onClearResetToken,
  onToggleTheme,
  onAuthenticated,
}: {
  isDark: boolean;
  resetToken?: string | null;
  onClearResetToken?: () => void;
  onToggleTheme: () => void;
  onAuthenticated: (user: User, isNewAccount: boolean, emailConfigured?: boolean) => void;
}) {
  const [mode, setMode] = useState<AuthMode>(resetToken ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (resetToken) {
      setMode('reset');
      setError('');
      setSuccessMsg('');
    }
  }, [resetToken]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setSuccessMsg('');
    if (next !== 'reset' && onClearResetToken) {
      onClearResetToken();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Please enter your email address.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.auth.forgotPassword(email.trim());
        setSuccessMsg(res.message);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not request reset link.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (password.length < 8) {
        setError('New password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        await api.auth.resetPassword(resetToken || '', password);
        setPassword('');
        setConfirmPassword('');
        setSuccessMsg('Password updated! You can now sign in with your new password.');
        setMode('login');
        if (onClearResetToken) onClearResetToken();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Reset link is invalid or expired.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await api.auth.register({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        onAuthenticated(res.user, true, res.emailConfigured);
      } else {
        const res = await api.auth.login({
          email: email.trim(),
          password,
        });
        onAuthenticated(res.user, false, res.emailConfigured);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="pt-safe pb-safe relative flex min-h-[100dvh] w-full flex-col lg:flex-row"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <button
        type="button"
        onClick={onToggleTheme}
        className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 flex h-9 w-9 items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bg-hover)] sm:right-5 sm:top-5"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--ink-secondary)',
        }}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {/* Left Editorial Showcase (Desktop) */}
      <div
        className="relative hidden flex-1 flex-col justify-between overflow-hidden border-r p-12 xl:p-16 lg:flex"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <FolioLogo className="h-8 w-8" />
          <span
            className="font-serif-editorial text-2xl font-medium tracking-tight"
            style={{ color: 'var(--ink)' }}
          >
            Folio
          </span>
        </div>

        <div className="my-auto max-w-lg py-10">
          <h1
            className="font-serif-editorial text-5xl leading-[1.12] font-normal tracking-tight xl:text-[3.4rem]"
            style={{ color: 'var(--ink)' }}
          >
            A quiet place for every thought.
          </h1>
          <p
            className="mt-5 text-[15.5px] leading-relaxed"
            style={{ color: 'var(--ink-secondary)' }}
          >
            Capture notes without clutter, organize them into calm pages, lock
            private ideas in your vault, and access everything from anywhere.
          </p>

          <div
            className="mt-10 rounded-2xl border p-6"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Feather className="h-3 w-3" />
                Personal
              </span>
              <span style={{ color: 'var(--ink-muted)' }}>Saved to cloud</span>
            </div>
            <h3
              className="font-serif-editorial mt-3.5 text-xl font-medium"
              style={{ color: 'var(--ink)' }}
            >
              Morning reflections
            </h3>
            <p
              className="mt-2 text-sm leading-relaxed"
              style={{ color: 'var(--ink-secondary)' }}
            >
              Focus on one meaningful thing before checking messages. Keep ideas
              light, revisit what lasts, and let the rest fade out.
            </p>
            <div
              className="mt-4 flex items-center gap-2 text-xs"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span
                className="inline-block h-3.5 w-3.5 rounded-[4px]"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              <span className="line-through opacity-75">Outline weekly goals</span>
            </div>
          </div>
        </div>

        <div
          className="grid grid-cols-3 gap-6 text-xs"
          style={{ color: 'var(--ink-muted)' }}
        >
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>Pages & tags</span>
          </div>
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>Synced securely</span>
          </div>
          <div className="flex items-center gap-2">
            <Feather className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>Vault & history</span>
          </div>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-[390px]">
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <FolioLogo className="h-8 w-8" />
            <span
              className="font-serif-editorial text-2xl font-medium tracking-tight"
              style={{ color: 'var(--ink)' }}
            >
              Folio
            </span>
          </div>

          <div className="mb-7 text-center lg:text-left">
            <h2
              className="font-serif-editorial text-3xl font-medium tracking-tight"
              style={{ color: 'var(--ink)' }}
            >
              {mode === 'login'
                ? 'Welcome back'
                : mode === 'register'
                  ? 'Create your space'
                  : mode === 'forgot'
                    ? 'Reset password'
                    : 'Choose a new password'}
            </h2>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
              {mode === 'login'
                ? 'Sign in to access your synced pages and notes.'
                : mode === 'register'
                  ? 'Start keeping your notes safely in the cloud.'
                  : mode === 'forgot'
                    ? 'Enter your account email and we will send you a reset link.'
                    : 'Enter a strong new password for your Folio account.'}
            </p>
          </div>

          {(mode === 'login' || mode === 'register') && (
            <div
              className="mb-6 grid grid-cols-2 rounded-xl border p-1"
              style={{
                backgroundColor: 'var(--bg-sidebar)',
                borderColor: 'var(--border)',
              }}
            >
              {(['login', 'register'] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => switchMode(tab)}
                    className="rounded-lg py-2 text-sm font-medium transition-all"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--ink-muted)',
                      boxShadow: active ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    {tab === 'login' ? 'Sign in' : 'Create account'}
                  </button>
                );
              })}
            </div>
          )}

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-80"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-medium"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="h-11 w-full rounded-xl border px-3.5 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[var(--accent-soft)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-medium"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-xl border px-3.5 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[var(--accent-soft)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {mode === 'reset' ? 'New password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'login' ? 'Enter your password' : 'At least 8 characters'
                    }
                    className="h-11 w-full rounded-xl border pl-3.5 pr-10 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[var(--accent-soft)]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--ink-muted)' }}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-1.5 block text-xs font-medium"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  Confirm new password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="h-11 w-full rounded-xl border px-3.5 text-sm outline-none transition-shadow focus:ring-2 focus:ring-[var(--accent-soft)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            )}

            {successMsg && (
              <div
                className="flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm leading-snug"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--ink)',
                }}
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent)' }}
                />
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div
                className="rounded-xl border px-3.5 py-2.5 text-sm leading-snug"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }}
                role="alert"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium transition-opacity hover:opacity-92 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-ink)',
              }}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Send reset link'
                    : 'Update password'}
            </button>
          </form>

          <p
            className="mt-6 text-center text-xs leading-relaxed"
            style={{ color: 'var(--ink-muted)' }}
          >
            Salted scrypt passwords, HttpOnly sessions, DB-backed login backoff,
            and full per-user database isolation.
          </p>
        </div>
      </div>
    </div>
  );
}
