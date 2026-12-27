import { useEffect, useRef, useState } from 'react';
import {
  EyeOff,
  FileStack,
  GripVertical,
  Hash,
  Lock,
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
import type { Page, Tag, User, ViewSelection } from '../types';

export function Sidebar({
  user,
  pages,
  tags,
  totalNotesCount,
  pinnedNotesCount,
  trashCount,
  vaultUnlocked,
  view,
  searchQuery,
  isDark,
  desktopHidden = false,
  mobileOpen,
  searchInputRef,
  onCloseMobile,
  onSelectView,
  onSearchChange,
  onOpenPalette,
  onCreatePage,
  onEditPage,
  onDeletePage,
  onReorderPages,
  onDropNoteOnPage,
  onCreateTag,
  onDeleteTag,
  onToggleTheme,
  onOpenAccount,
}: {
  user: User;
  pages: Page[];
  tags: Tag[];
  totalNotesCount: number;
  pinnedNotesCount: number;
  trashCount: number;
  vaultUnlocked: boolean;
  view: ViewSelection;
  searchQuery: string;
  isDark: boolean;
  desktopHidden?: boolean;
  mobileOpen: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onCloseMobile: () => void;
  onSelectView: (next: ViewSelection) => void;
  onSearchChange: (q: string) => void;
  onOpenPalette: () => void;
  onCreatePage: () => void;
  onEditPage: (page: Page) => void;
  onDeletePage: (page: Page) => void;
  onReorderPages: (orderedIds: string[]) => void;
  onDropNoteOnPage: (noteId: string, targetPageId: string) => void;
  onCreateTag: (name: string) => Promise<void>;
  onDeleteTag: (tag: Tag) => void;
  onToggleTheme: () => void;
  onOpenAccount: () => void;
}) {
  const [openMenuPageId, setOpenMenuPageId] = useState<string | null>(null);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dropTargetPageId, setDropTargetPageId] = useState<string | null>(null);
  const [dropNotePageId, setDropNotePageId] = useState<string | null>(null);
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

  const handleAddTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTagName.trim().replace(/^#+/, '');
    if (!cleaned) {
      setAddingTag(false);
      return;
    }
    try {
      await onCreateTag(cleaned);
      setNewTagName('');
      setAddingTag(false);
    } catch {
      // Handled via parent toast
    }
  };

  const sidebarContent = (
    <aside
      className="pt-safe pb-safe flex h-full w-[82vw] max-w-[300px] shrink-0 flex-col border-r select-none lg:w-[260px]"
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

      {/* Search + Quick Switcher trigger */}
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
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenPalette();
              }}
              title="Open Quick Switcher (⌘K)"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 font-sans text-[10px] font-medium hover:bg-[var(--bg-hover)]"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--ink-muted)',
              }}
            >
              ⌘K
            </button>
          )}
        </div>
      </div>

      {/* Scrollable nav region */}
      <div className="folio-scroll flex-1 overflow-y-auto px-2.5 pb-4">
        {/* Built-in views */}
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => handleNav({ kind: 'all' })}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors"
            style={{
              backgroundColor:
                view.kind === 'all' && !searchQuery ? 'var(--bg-active)' : 'transparent',
              color:
                view.kind === 'all' && !searchQuery ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <FileStack className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>All Notes</span>
            </span>
            <span className="text-xs tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {totalNotesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNav({ kind: 'pinned' })}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13.5px] font-medium transition-colors"
            style={{
              backgroundColor:
                view.kind === 'pinned' && !searchQuery ? 'var(--bg-active)' : 'transparent',
              color:
                view.kind === 'pinned' && !searchQuery ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Pin className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>Pinned</span>
            </span>
            <span className="text-xs tabular-nums" style={{ color: 'var(--ink-muted)' }}>
              {pinnedNotesCount}
            </span>
          </button>
        </div>

        {/* Pages section (drag to reorder + drop notes to move) */}
        <div className="mt-5">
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
            <div className="px-2 py-2.5">
              <button
                type="button"
                onClick={onCreatePage}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-secondary)' }}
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
                const isDropLine = dropTargetPageId === page.id && draggedPageId !== page.id;
                const isNoteDrop = dropNotePageId === page.id;

                return (
                  <div
                    key={page.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedPageId(page.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('application/x-folio-page', page.id);
                    }}
                    onDragEnd={() => {
                      setDraggedPageId(null);
                      setDropTargetPageId(null);
                      setDropNotePageId(null);
                    }}
                    onDragOver={(e) => {
                      const hasNote = e.dataTransfer.types.includes('application/x-folio-note');
                      const hasPage = e.dataTransfer.types.includes('application/x-folio-page');
                      if (hasNote || hasPage) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (hasNote) setDropNotePageId(page.id);
                        else if (hasPage) setDropTargetPageId(page.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dropTargetPageId === page.id) setDropTargetPageId(null);
                      if (dropNotePageId === page.id) setDropNotePageId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const noteId = e.dataTransfer.getData('application/x-folio-note');
                      const srcPageId = e.dataTransfer.getData('application/x-folio-page');
                      setDropTargetPageId(null);
                      setDropNotePageId(null);
                      setDraggedPageId(null);

                      if (noteId) {
                        onDropNoteOnPage(noteId, page.id);
                        return;
                      }
                      if (srcPageId && srcPageId !== page.id) {
                        const order = pages.map((p) => p.id);
                        const fromIdx = order.indexOf(srcPageId);
                        const toIdx = order.indexOf(page.id);
                        if (fromIdx !== -1 && toIdx !== -1) {
                          order.splice(fromIdx, 1);
                          order.splice(toIdx, 0, srcPageId);
                          onReorderPages(order);
                        }
                      }
                    }}
                    className={`group relative flex items-center rounded-xl transition-all ${
                      isDropLine ? 'drop-line-top' : ''
                    } ${isNoteDrop ? 'drop-target-active' : ''}`}
                    style={{ opacity: draggedPageId === page.id ? 0.5 : 1 }}
                  >
                    <button
                      type="button"
                      onClick={() => handleNav({ kind: 'page', pageId: page.id })}
                      className="flex w-full items-center justify-between rounded-xl px-2 py-2 pr-8 text-left text-[13.5px] font-medium transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--bg-active)' : 'transparent',
                        color: isActive ? 'var(--ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <GripVertical
                          className="hidden h-3 w-3 shrink-0 cursor-grab opacity-0 transition-opacity group-hover:opacity-45 lg:block"
                          style={{ color: 'var(--ink-muted)' }}
                        />
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                          style={{ backgroundColor: palette.softBg, color: palette.text }}
                        >
                          <PageIconGlyph icon={page.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="truncate">{page.title}</span>
                      </span>
                      <span
                        className="ml-2 text-xs tabular-nums transition-opacity lg:group-hover:opacity-0"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {page.noteCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuPageId(menuOpen ? null : page.id);
                      }}
                      className="absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md opacity-70 transition-all hover:bg-[var(--bg-hover)] focus:opacity-100 lg:h-6 lg:w-6 lg:right-1.5 lg:opacity-0 lg:group-hover:opacity-100"
                      style={{
                        color: 'var(--ink-muted)',
                        opacity: menuOpen ? 1 : undefined,
                      }}
                      aria-label={`Options for ${page.title}`}
                    >
                      <MoreHorizontal className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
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
                          Move to Trash
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Tags section */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <span
              className="text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              Tags
            </span>
            <button
              type="button"
              onClick={() => setAddingTag((v) => !v)}
              className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-secondary)' }}
              title="New tag"
              aria-label="Create new tag"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {addingTag && (
            <form onSubmit={handleAddTagSubmit} className="mb-2 px-1.5">
              <input
                type="text"
                autoFocus
                maxLength={32}
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onBlur={() => {
                  if (!newTagName.trim()) setAddingTag(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setNewTagName('');
                    setAddingTag(false);
                  }
                }}
                placeholder="e.g. work, reading…"
                className="h-8 w-full rounded-lg border px-2.5 text-xs outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </form>
          )}

          {tags.length > 0 && (
            <div className="space-y-0.5">
              {tags.map((tag) => {
                const isActive =
                  view.kind === 'tag' && view.tagId === tag.id && !searchQuery;
                const pal = getPageColor(tag.color, isDark);
                return (
                  <div key={tag.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => handleNav({ kind: 'tag', tagId: tag.id })}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 pr-8 text-[13px] transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--bg-active)' : 'transparent',
                        color: isActive ? 'var(--ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Hash className="h-3.5 w-3.5 shrink-0" style={{ color: pal.text }} />
                        <span className="truncate">{tag.name}</span>
                      </span>
                      <span
                        className="text-xs tabular-nums lg:group-hover:opacity-0"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        {tag.noteCount ?? 0}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTag(tag);
                      }}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 opacity-65 transition-opacity hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] lg:right-2 lg:p-0.5 lg:opacity-0 lg:group-hover:opacity-100"
                      style={{ color: 'var(--ink-muted)' }}
                      title={`Delete tag #${tag.name}`}
                      aria-label={`Delete tag ${tag.name}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Vault & Trash */}
        <div
          className="mt-5 space-y-0.5 border-t pt-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => handleNav({ kind: 'hidden' })}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors"
            style={{
              backgroundColor:
                view.kind === 'hidden' && !searchQuery ? 'var(--bg-active)' : 'transparent',
              color:
                view.kind === 'hidden' && !searchQuery ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2.5">
              {vaultUnlocked ? (
                <EyeOff className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              ) : (
                <Lock className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              )}
              <span>Hidden Vault</span>
            </span>
            {vaultUnlocked && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px]"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                Open
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNav({ kind: 'trash' })}
            className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors"
            style={{
              backgroundColor:
                view.kind === 'trash' && !searchQuery ? 'var(--bg-active)' : 'transparent',
              color:
                view.kind === 'trash' && !searchQuery ? 'var(--danger)' : 'var(--ink-secondary)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>Trash</span>
            </span>
            {trashCount > 0 && (
              <span className="text-xs tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                {trashCount}
              </span>
            )}
          </button>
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
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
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
      {!desktopHidden && <div className="hidden h-full lg:block">{sidebarContent}</div>}
      {mobileOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-40 flex bg-black/35 backdrop-blur-[2px] lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="animate-slide-in-left h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
