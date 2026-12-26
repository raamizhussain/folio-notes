import { FileStack, FolderOpen, Plus, Search, User as UserIcon } from 'lucide-react';
import type { ViewSelection } from '../types';

export function MobileNav({
  view,
  sidebarOpen,
  canCreateNote,
  onSelectAllNotes,
  onOpenPages,
  onCreateNote,
  onOpenSearch,
  onOpenAccount,
}: {
  view: ViewSelection;
  sidebarOpen: boolean;
  canCreateNote: boolean;
  onSelectAllNotes: () => void;
  onOpenPages: () => void;
  onCreateNote: () => void;
  onOpenSearch: () => void;
  onOpenAccount: () => void;
}) {
  const isAllActive = view.kind === 'all' && !sidebarOpen;

  return (
    <nav
      aria-label="Mobile navigation"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md md:hidden"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 92%, transparent)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
        <button
          type="button"
          onClick={onSelectAllNotes}
          className="flex h-full flex-col items-center justify-center gap-0.5 transition-opacity active:opacity-70"
          style={{ color: isAllActive ? 'var(--accent)' : 'var(--ink-muted)' }}
          aria-current={isAllActive ? 'page' : undefined}
        >
          <FileStack className="h-5 w-5" strokeWidth={isAllActive ? 2.1 : 1.7} />
          <span className="text-[10px] font-medium">Notes</span>
        </button>

        <button
          type="button"
          onClick={onOpenPages}
          className="flex h-full flex-col items-center justify-center gap-0.5 transition-opacity active:opacity-70"
          style={{
            color:
              sidebarOpen || view.kind === 'page' || view.kind === 'tag' || view.kind === 'hidden' || view.kind === 'trash'
                ? 'var(--accent)'
                : 'var(--ink-muted)',
          }}
        >
          <FolderOpen className="h-5 w-5" strokeWidth={1.7} />
          <span className="text-[10px] font-medium">Pages</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onCreateNote}
            aria-label={canCreateNote ? 'Create new note' : 'Create first page'}
            className="flex h-11 w-11 items-center justify-center rounded-2xl shadow-md transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            <Plus className="h-5.5 w-5.5" strokeWidth={2.3} />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-full flex-col items-center justify-center gap-0.5 transition-opacity active:opacity-70"
          style={{ color: 'var(--ink-muted)' }}
        >
          <Search className="h-5 w-5" strokeWidth={1.7} />
          <span className="text-[10px] font-medium">Search</span>
        </button>

        <button
          type="button"
          onClick={onOpenAccount}
          className="flex h-full flex-col items-center justify-center gap-0.5 transition-opacity active:opacity-70"
          style={{ color: 'var(--ink-muted)' }}
        >
          <UserIcon className="h-5 w-5" strokeWidth={1.7} />
          <span className="text-[10px] font-medium">Account</span>
        </button>
      </div>
    </nav>
  );
}
