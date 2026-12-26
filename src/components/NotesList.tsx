import {
  ArrowUpDown,
  EyeOff,
  FilePlus2,
  Hash,
  Lock,
  Menu,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { getPageColor } from '../lib/constants';
import { formatRelativeTime, getNotePreview } from '../lib/format';
import { PageIconGlyph } from './Icons';
import type { Note, NoteSort, Page, Tag, ViewSelection } from '../types';

export function NotesList({
  notes,
  pagesById,
  activeNoteId,
  currentPage,
  currentTag,
  view,
  searchQuery,
  sort,
  isDark,
  canCreateNote,
  onOpenSidebar,
  onSelectNote,
  onCreateNote,
  onTogglePin,
  onDeleteNote,
  onEditPage,
  onDeletePage,
  onLockVault,
  onSortChange,
  onClearSearch,
}: {
  notes: Note[];
  pagesById: Map<string, Page>;
  activeNoteId: string | null;
  currentPage: Page | null;
  currentTag: Tag | null;
  view: ViewSelection;
  searchQuery: string;
  sort: NoteSort;
  isDark: boolean;
  canCreateNote: boolean;
  onOpenSidebar: () => void;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onTogglePin: (note: Note) => void;
  onDeleteNote: (note: Note) => void;
  onEditPage: (page: Page) => void;
  onDeletePage: (page: Page) => void;
  onLockVault: () => void;
  onSortChange: (sort: NoteSort) => void;
  onClearSearch: () => void;
}) {
  const isSearching = searchQuery.trim().length > 0;
  const isHiddenView = !isSearching && view.kind === 'hidden';

  const heading = isSearching
    ? 'Search results'
    : view.kind === 'all'
      ? 'All Notes'
      : view.kind === 'pinned'
        ? 'Pinned'
        : view.kind === 'hidden'
          ? 'Hidden Vault'
          : view.kind === 'tag'
            ? `#${currentTag?.name ?? 'Tag'}`
            : currentPage?.title ?? 'Page';

  const currentPalette = currentPage
    ? getPageColor(currentPage.color, isDark)
    : currentTag
      ? getPageColor(currentTag.color, isDark)
      : null;

  const showPageBadge = isSearching || view.kind !== 'page';

  return (
    <section
      className="flex h-full w-full shrink-0 flex-col border-r md:w-[304px] xl:w-[324px]"
      style={{
        backgroundColor: 'var(--bg-list)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Header */}
      <div
        className="pt-safe flex min-h-14 shrink-0 items-center justify-between gap-2 border-b px-3.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex min-w-0 items-center gap-2 py-2">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] lg:hidden"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="Open pages menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {!isSearching && currentPage && currentPalette && (
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: currentPalette.softBg, color: currentPalette.text }}
            >
              <PageIconGlyph icon={currentPage.icon} className="h-3.5 w-3.5" />
            </span>
          )}

          {!isSearching && currentTag && currentPalette && (
            <Hash className="h-4 w-4 shrink-0" style={{ color: currentPalette.text }} />
          )}

          {isHiddenView && (
            <EyeOff className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          )}

          <h1
            className="truncate font-serif-editorial text-[19px] font-medium tracking-tight"
            style={{ color: 'var(--ink)' }}
          >
            {heading}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isHiddenView && (
            <button
              type="button"
              onClick={onLockVault}
              className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-secondary)' }}
              title="Lock vault now"
            >
              <Lock className="h-3 w-3" />
              Lock
            </button>
          )}

          {!isSearching && currentPage && (
            <>
              <button
                type="button"
                onClick={() => onEditPage(currentPage)}
                className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--ink-muted)' }}
                title="Edit page"
                aria-label="Edit page"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeletePage(currentPage)}
                className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                style={{ color: 'var(--ink-muted)' }}
                title="Move page to Trash"
                aria-label="Move page to Trash"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onCreateNote}
            disabled={!canCreateNote}
            className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-opacity hover:opacity-92 disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            title={
              canCreateNote
                ? isHiddenView
                  ? 'New hidden note'
                  : 'New note (Ctrl/Cmd + N)'
                : 'Create a page first'
            }
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.3} />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Sub-header meta & sort */}
      <div
        className="flex items-center justify-between px-4 py-2 text-[11.5px]"
        style={{ color: 'var(--ink-muted)' }}
      >
        <span className="truncate">
          {isSearching ? (
            <>
              {notes.length} {notes.length === 1 ? 'match' : 'matches'} for “{searchQuery.trim()}”
            </>
          ) : (
            <>
              {notes.length} {notes.length === 1 ? 'note' : 'notes'}
            </>
          )}
        </span>

        {isSearching ? (
          <button
            type="button"
            onClick={onClearSearch}
            className="font-medium transition-opacity hover:opacity-75"
            style={{ color: 'var(--accent)' }}
          >
            Clear
          </button>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-[var(--ink-secondary)]">
            <ArrowUpDown className="h-3 w-3" />
            <select
              value={sort}
              onChange={(e) => onSortChange(e.target.value as NoteSort)}
              aria-label="Sort notes"
              className="cursor-pointer bg-transparent text-[11.5px] font-medium outline-none"
              style={{ color: 'inherit' }}
            >
              <option value="updated">Updated</option>
              <option value="created">Created</option>
              <option value="title">Title</option>
            </select>
          </label>
        )}
      </div>

      {/* Scrollable notes list */}
      <div className="folio-scroll flex-1 overflow-y-auto px-2.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-6">
        {notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div
              className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--bg-hover)', color: 'var(--ink-muted)' }}
            >
              {isSearching ? (
                <Search className="h-5 w-5" strokeWidth={1.6} />
              ) : view.kind === 'pinned' ? (
                <Pin className="h-5 w-5" strokeWidth={1.6} />
              ) : isHiddenView ? (
                <EyeOff className="h-5 w-5" strokeWidth={1.6} />
              ) : (
                <FilePlus2 className="h-5 w-5" strokeWidth={1.6} />
              )}
            </div>
            <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
              {isSearching
                ? 'No matching notes'
                : view.kind === 'pinned'
                  ? 'No pinned notes yet'
                  : isHiddenView
                    ? 'No hidden notes yet'
                    : 'No notes here yet'}
            </p>
            <p
              className="mt-1 max-w-[215px] text-xs leading-relaxed"
              style={{ color: 'var(--ink-muted)' }}
            >
              {isSearching
                ? 'Try a different keyword or clear the search filter.'
                : view.kind === 'pinned'
                  ? 'Pin your favorite or active notes to keep them close.'
                  : isHiddenView
                    ? 'Notes created here stay protected behind your vault passkey.'
                    : canCreateNote
                      ? 'Start a new note and jot down whatever is on your mind.'
                      : 'Create a page in the sidebar to begin writing.'}
            </p>
            {!isSearching && view.kind !== 'pinned' && canCreateNote && (
              <button
                type="button"
                onClick={onCreateNote}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                {isHiddenView ? 'New hidden note' : 'Write a note'}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            {notes.map((note) => {
              const active = note.id === activeNoteId;
              const page = pagesById.get(note.pageId);
              const pagePalette = page ? getPageColor(page.color, isDark) : null;
              const preview = note.isLocked ? '' : getNotePreview(note.content);

              return (
                <div
                  key={note.id}
                  draggable={!isHiddenView}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('application/x-folio-note', note.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectNote(note.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNote(note.id);
                    }
                  }}
                  className="group relative rounded-xl border px-3.5 py-3 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)]"
                  style={{
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    borderColor: active ? 'var(--border)' : 'transparent',
                    boxShadow: active ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  {active && (
                    <span
                      className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-r-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {note.hasPassword && (
                        <Lock
                          className="h-3 w-3 shrink-0"
                          style={{ color: 'var(--accent)' }}
                        />
                      )}
                      {note.isPinned && !note.isHidden && (
                        <Pin
                          className="h-3 w-3 shrink-0 rotate-45"
                          style={{ color: 'var(--accent)' }}
                          strokeWidth={2.2}
                        />
                      )}
                      <h3
                        className="truncate text-[13.5px] font-medium"
                        style={{
                          color: note.title.trim() ? 'var(--ink)' : 'var(--ink-muted)',
                        }}
                      >
                        {note.title.trim() || 'Untitled note'}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-75 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
                      {!note.isHidden && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(note);
                          }}
                          className="rounded-md p-1.5 transition-colors hover:bg-[var(--bg-hover)] md:p-1"
                          style={{
                            color: note.isPinned ? 'var(--accent)' : 'var(--ink-muted)',
                          }}
                          title={note.isPinned ? 'Unpin note' : 'Pin note'}
                          aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                        >
                          <Pin className="h-3.5 w-3.5 md:h-3 md:w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNote(note);
                        }}
                        className="rounded-md p-1.5 transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] md:p-1"
                        style={{ color: 'var(--ink-muted)' }}
                        title="Move note to Trash"
                        aria-label="Move note to Trash"
                      >
                        <Trash2 className="h-3.5 w-3.5 md:h-3 md:w-3" />
                      </button>
                    </div>
                  </div>

                  <p
                    className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {note.isLocked
                      ? 'Password protected — click to unlock'
                      : preview || 'No additional text'}
                  </p>

                  {/* Tags mini chips */}
                  {note.tags && note.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {note.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag.id}
                          className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: 'var(--bg-hover)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          #{tag.name}
                        </span>
                      ))}
                      {note.tags.length > 3 && (
                        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          +{note.tags.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <span style={{ color: 'var(--ink-muted)' }}>
                      {formatRelativeTime(note.updatedAt)}
                    </span>

                    {showPageBadge && page && pagePalette && !note.isHidden && (
                      <span
                        className="inline-flex max-w-[130px] items-center gap-1 truncate rounded-md px-1.5 py-0.5 font-medium"
                        style={{ backgroundColor: pagePalette.softBg, color: pagePalette.text }}
                      >
                        <PageIconGlyph icon={page.icon} className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{page.title}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
