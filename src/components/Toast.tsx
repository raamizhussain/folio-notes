import { AlertCircle, Check, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col gap-2"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'default';
        return (
          <div
            key={toast.id}
            className="animate-slide-up pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor:
                tone === 'error' ? 'var(--danger)' : 'var(--border)',
              color: 'var(--ink)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            {tone === 'success' && (
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Check className="h-3 w-3" strokeWidth={2.5} />
              </span>
            )}
            {tone === 'error' && (
              <AlertCircle
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--danger)' }}
              />
            )}
            {tone === 'default' && (
              <Info
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--ink-muted)' }}
              />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-0.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
