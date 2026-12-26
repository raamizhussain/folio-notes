import { useEffect, useRef, useState } from 'react';
import {
  FileStack,
  Moon,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { getPageColor } from '../lib/constants';
import { getInitials } from '../lib/format';
import { FolioLogo, PageIconGlyph } from './Icons';
import type { Page, User, ViewSelection } from '../types';

export function Sidebar({
  user,
  pages,
  totalNotesCount,
  pinnedNotesCount,
  view,
  searchQuery,
  isDark,
  mobileOpen,
  searchInputRef,
  onCloseMobile,
  onSelectView,
  onSearchChange,
  onCreatePage,
  onEditPage,
  onDeletePage,
  onToggleTheme,
  onOpenAccount,
}: {
  user: User;
  pages: Page[];
  totalNotesCount: number;
  pinnedNotesCount: number;
  view: ViewSelection;
  searchQuery: string;
  isDark: boolean;
  mobileOpen: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onCloseMobile: () => void;
  onSelectView: (next: ViewSelection) => void;
  onSearchChange: (q: string) => void;
  onCreatePage: () => void;
  onEditPage: (page: Page) => void;
  onDeletePage: (page: Page) => void;
  onToggleTheme: () => void;
  onOpenAccount: () => void;
}) {
  const [openMenuPageId, setOpenMenuPageId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuPageId) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuPageId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuPageId(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuPageId]);

  const handleNav = (next: ViewSelection) => {
    onSelectView(next);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside
      className="flex h-full w-[256px] shrink-0 flex-col border-r select-none"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top brand bar */}
      <div className="flex h-14 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <FolioLogo className="h-6 w-6" />
          <span
            className="font-serif-editorial text-xl font-medium tracking-tight"
            style={{ color: 'var(--ink)' }}
          >
            Folio
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            title={isDark ? 'Light mode' : 'Dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] lg:hidden"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-3 pb-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: 'var(--ink-muted)' }}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes…"
            aria-label="Search all notes"
            className="h-9 w-full rounded-xl border pl-8.5 pr-12 text-[13px] outline-none transition-shadow focus:ring-2 focus:ring-[var(--accent-soft)]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 font-sans text-[10px] font-medium"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--ink-muted)',
              }}
            >
              ⌘K
            </kbd>
          )}
        </div>
      </div>

      {/* Nav scroll region */}
      <div className="folio-scroll flex-1 overflow-y-auto px-2.5 pb-4">
        {/* Built-in views */}
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => handleNav({ kind: 'all' })}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors"
            style={{
              backgroundColor:
                view.kind === 'all' && !searchQuery
                  ? 'var(--bg-active)'
                  : 'transparent',
              color:
                view.kind === 'all' && !searchQuery
                  ? 'var(--accent)'
                  : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <FileStack className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>All Notes</span>
            </span>
            <span
              className="text-xs tabular-nums"
              style={{ color: 'var(--ink-muted)' }}
            >
              {totalNotesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNav({ kind: 'pinned' })}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors"
            style={{
              backgroundColor:
                view.kind === 'pinned' && !searchQuery
                  ? 'var(--bg-active)'
                  : 'transparent',
              color:
                view.kind === 'pinned' && !searchQuery
                  ? 'var(--accent)'
                  : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Pin className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>Pinned</span>
            </span>
            <span
              className="text-xs tabular-nums"
              style={{ color: 'var(--ink-muted)' }}
            >
              {pinnedNotesCount}
            </span>
          </button>
        </div>

        {/* Pages section */}
        <div className="mt-6">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <span
              className="text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              Pages
            </span>
            <button
              type="button"
              onClick={onCreatePage}
              className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-secondary)' }}
              title="New page"
              aria-label="Create new page"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {pages.length === 0 ? (
            <div className="px-2 py-3">
              <button
                type="button"
                onClick={onCreatePage}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  borderColor: 'var(--border)',
                  color: 'var(--ink-secondary)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Create your first page
              </button>
            </div>
          ) : (
            <div className="space-y-0.5">
              {pages.map((page) => {
                const isActive =
                  view.kind === 'page' && view.pageId === page.id && !searchQuery;
                const palette = getPageColor(page.color, isDark);
                const menuOpen = openMenuPageId === page.id;

                return (
                  <div
                    key={page.id}
                    className="group relative flex items-center"
                  >
                    <button
                      type="button"
                      onClick={() => handleNav({ kind: 'page', pageId: page.id })}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 pr-8 text-left text-[13.5px] font-medium transition-colors"
                      style={{
                        backgroundColor: isActive
                          ? 'var(--bg-active)'
                          : 'transparent',
                        color: isActive ? 'var(--ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: palette.softBg,
                            color: palette.text,
                          }}
                        >
                          <PageIconGlyph icon={page.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{page.title}</span>
                      </span>
                      <span
                        className="ml-2 text-xs tabular-nums transition-opacity group-hover:opacity-0"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {page.noteCount}
                      </span>
                    </button>

                    {/* Hover menu trigger */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuPageId(menuOpen ? null : page.id);
                      }}
                      className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md opacity-0 transition-all hover:bg-[var(--bg-hover)] group-hover:opacity-100 focus:opacity-100"
                      style={{
                        color: 'var(--ink-muted)',
                        opacity: menuOpen ? 1 : undefined,
                      }}
                      aria-label={`Options for ${page.title}`}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>

                    {menuOpen && (
                      <div
                        ref={menuRef}
                        className="animate-scale-in absolute right-1 top-10 z-30 w-40 rounded-xl border p-1"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border)',
                          boxShadow: 'var(--shadow-float)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuPageId(null);
                            onEditPage(page);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)]"
                          style={{ color: 'var(--ink)' }}
                        >
                          <Pencil className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
                          Edit page
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuPageId(null);
                            onDeletePage(page);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-[var(--danger-soft)]"
                          style={{ color: 'var(--danger)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete page
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={onCreatePage}
                className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--ink-muted)' }}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-dashed" style={{ borderColor: 'var(--border)' }}>
                  <Plus className="h-3.5 w-3.5" />
                </span>
                <span>New page</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom user profile strip */}
      <div
        className="border-t p-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={onOpenAccount}
          className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
        >
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
          >
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className="truncate text-[13px] font-medium leading-tight"
              style={{ color: 'var(--ink)' }}
            >
              {user.name}
            </div>
            <div
              className="flex items-center gap-1.5 truncate text-[11px]"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              <span className="truncate">Synced to cloud</span>
            </div>
          </div>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden h-full lg:block">{sidebarContent}</div>

      {/* Mobile / tablet slide-over drawer */}
      {mobileOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-40 flex bg-black/35 backdrop-blur-[2px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
