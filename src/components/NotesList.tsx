import {
  ArrowUpDown,
  FilePlus2,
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
import type { Note, NoteSort, Page, ViewSelection } from '../types';

export function NotesList({
  notes,
  pagesById,
  activeNoteId,
  currentPage,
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
  onSortChange,
  onClearSearch,
}: {
  notes: Note[];
  pagesById: Map<string, Page>;
  activeNoteId: string | null;
  currentPage: Page | null;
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
  onSortChange: (sort: NoteSort) => void;
  onClearSearch: () => void;
}) {
  const isSearching = searchQuery.trim().length > 0;
  const heading = isSearching
    ? 'Search results'
    : view.kind === 'all'
      ? 'All Notes'
      : view.kind === 'pinned'
        ? 'Pinned'
        : currentPage?.title ?? 'Page';

  const currentPalette = currentPage
    ? getPageColor(currentPage.color, isDark)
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
        className="flex h-14 items-center justify-between gap-2 border-b px-3.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] lg:hidden"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="Open pages menu"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          {!isSearching && currentPage && currentPalette && (
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: currentPalette.softBg,
                color: currentPalette.text,
              }}
            >
              <PageIconGlyph icon={currentPage.icon} className="h-3.5 w-3.5" />
            </span>
          )}

          <h1
            className="truncate font-serif-editorial text-[19px] font-medium tracking-tight"
            style={{ color: 'var(--ink)' }}
          >
            {heading}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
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
                title="Delete page"
                aria-label="Delete page"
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
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
            title={
              canCreateNote
                ? 'New note (Ctrl/Cmd + N)'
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
      <div className="folio-scroll flex-1 overflow-y-auto px-2.5 pb-6">
        {notes.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div
              className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--bg-hover)',
                color: 'var(--ink-muted)',
              }}
            >
              {isSearching ? (
                <Search className="h-5 w-5" strokeWidth={1.6} />
              ) : view.kind === 'pinned' ? (
                <Pin className="h-5 w-5" strokeWidth={1.6} />
              ) : (
                <FilePlus2 className="h-5 w-5" strokeWidth={1.6} />
              )}
            </div>
            <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
              {isSearching
                ? 'No matching notes'
                : view.kind === 'pinned'
                  ? 'No pinned notes yet'
                  : 'No notes here yet'}
            </p>
            <p
              className="mt-1 max-w-[210px] text-xs leading-relaxed"
              style={{ color: 'var(--ink-muted)' }}
            >
              {isSearching
                ? 'Try a different keyword or clear the search filter.'
                : view.kind === 'pinned'
                  ? 'Pin your favorite or active notes to keep them close.'
                  : canCreateNote
                    ? 'Start a new note and jot down whatever is on your mind.'
                    : 'Create a page in the sidebar to begin writing.'}
            </p>
            {!isSearching && view.kind !== 'pinned' && canCreateNote && (
              <button
                type="button"
                onClick={onCreateNote}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Write a note
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            {notes.map((note) => {
              const active = note.id === activeNoteId;
              const page = pagesById.get(note.pageId);
              const pagePalette = page ? getPageColor(page.color, isDark) : null;
              const preview = getNotePreview(note.content);

              return (
                <div
                  key={note.id}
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
                    backgroundColor: active
                      ? 'var(--bg-elevated)'
                      : 'transparent',
                    borderColor: active ? 'var(--border)' : 'transparent',
                    boxShadow: active ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  {/* Subtle active accent indicator */}
                  {active && (
                    <span
                      className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-r-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  )}

                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {note.isPinned && (
                        <Pin
                          className="h-3 w-3 shrink-0 rotate-45"
                          style={{ color: 'var(--accent)' }}
                          strokeWidth={2.2}
                        />
                      )}
                      <h3
                        className="truncate text-[13.5px] font-medium"
                        style={{
                          color: note.title.trim()
                            ? 'var(--ink)'
                            : 'var(--ink-muted)',
                        }}
                      >
                        {note.title.trim() || 'Untitled note'}
                      </h3>
                    </div>

                    {/* Hover quick actions */}
                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(note);
                        }}
                        className="rounded-md p-1 transition-colors hover:bg-[var(--bg-hover)]"
                        style={{
                          color: note.isPinned
                            ? 'var(--accent)'
                            : 'var(--ink-muted)',
                        }}
                        title={note.isPinned ? 'Unpin note' : 'Pin note'}
                        aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNote(note);
                        }}
                        className="rounded-md p-1 transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        style={{ color: 'var(--ink-muted)' }}
                        title="Delete note"
                        aria-label="Delete note"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <p
                    className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {preview || 'No additional text'}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                    <span style={{ color: 'var(--ink-muted)' }}>
                      {formatRelativeTime(note.updatedAt)}
                    </span>

                    {showPageBadge && page && pagePalette && (
                      <span
                        className="inline-flex max-w-[130px] items-center gap-1 truncate rounded-md px-1.5 py-0.5 font-medium"
                        style={{
                          backgroundColor: pagePalette.softBg,
                          color: pagePalette.text,
                        }}
                      >
                        <PageIconGlyph
                          icon={page.icon}
                          className="h-2.5 w-2.5 shrink-0"
                        />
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
