import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EyeOff,
  FileText,
  Hash,
  Lock,
  Maximize2,
  Moon,
  Pin,
  Plus,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import { getPageColor } from '../lib/constants';
import { PageIconGlyph } from './Icons';
import type { Note, Page, Tag, ViewSelection } from '../types';

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Notes' | 'Pages' | 'Tags' | 'Views';
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  notes,
  pages,
  tags,
  isDark,
  onClose,
  onSelectNote,
  onSelectView,
  onCreateNote,
  onCreatePage,
  onToggleTheme,
  onToggleFocus,
}: {
  open: boolean;
  notes: Note[];
  pages: Page[];
  tags: Tag[];
  isDark: boolean;
  onClose: () => void;
  onSelectNote: (noteId: string) => void;
  onSelectView: (view: ViewSelection) => void;
  onCreateNote: () => void;
  onCreatePage: () => void;
  onToggleTheme: () => void;
  onToggleFocus: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const pagesById = new Map(pages.map((p) => [p.id, p]));
    const list: PaletteItem[] = [];

    const actions: PaletteItem[] = [
      {
        id: 'act-new-note',
        group: 'Actions',
        title: 'New note',
        subtitle: 'Create a blank note in the current page',
        icon: <Plus className="h-4 w-4" />,
        onSelect: () => {
          onClose();
          onCreateNote();
        },
      },
      {
        id: 'act-new-page',
        group: 'Actions',
        title: 'New page',
        subtitle: 'Organize notes in a new page',
        icon: <Plus className="h-4 w-4" />,
        onSelect: () => {
          onClose();
          onCreatePage();
        },
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: isDark ? 'Switch to light mode' : 'Switch to dark mode',
        icon: isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act-focus',
        group: 'Actions',
        title: 'Toggle focus mode',
        icon: <Maximize2 className="h-4 w-4" />,
        onSelect: () => {
          onToggleFocus();
          onClose();
        },
      },
    ];

    const views: PaletteItem[] = [
      {
        id: 'view-all',
        group: 'Views',
        title: 'All Notes',
        icon: <FileText className="h-4 w-4" />,
        onSelect: () => {
          onSelectView({ kind: 'all' });
          onClose();
        },
      },
      {
        id: 'view-pinned',
        group: 'Views',
        title: 'Pinned Notes',
        icon: <Pin className="h-4 w-4" />,
        onSelect: () => {
          onSelectView({ kind: 'pinned' });
          onClose();
        },
      },
      {
        id: 'view-hidden',
        group: 'Views',
        title: 'Hidden Vault',
        icon: <EyeOff className="h-4 w-4" />,
        onSelect: () => {
          onSelectView({ kind: 'hidden' });
          onClose();
        },
      },
      {
        id: 'view-trash',
        group: 'Views',
        title: 'Trash',
        icon: <Trash2 className="h-4 w-4" />,
        onSelect: () => {
          onSelectView({ kind: 'trash' });
          onClose();
        },
      },
    ];

    const noteItems: PaletteItem[] = notes
      .filter((n) => {
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          (!n.isLocked && n.content.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 20 : 8)
      .map((n) => {
        const pg = pagesById.get(n.pageId);
        return {
          id: `note-${n.id}`,
          group: 'Notes',
          title: n.title.trim() || 'Untitled note',
          subtitle: n.isLocked ? 'Password protected' : pg?.title,
          icon: n.isLocked ? (
            <Lock className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          ) : (
            <FileText className="h-4 w-4" />
          ),
          onSelect: () => {
            onSelectNote(n.id);
            onClose();
          },
        };
      });

    const pageItems: PaletteItem[] = pages
      .filter((p) => !q || p.title.toLowerCase().includes(q))
      .map((p) => {
        const pal = getPageColor(p.color, isDark);
        return {
          id: `page-${p.id}`,
          group: 'Pages',
          title: p.title,
          subtitle: `${p.noteCount} ${p.noteCount === 1 ? 'note' : 'notes'}`,
          icon: (
            <span style={{ color: pal.text }}>
              <PageIconGlyph icon={p.icon} className="h-4 w-4" />
            </span>
          ),
          onSelect: () => {
            onSelectView({ kind: 'page', pageId: p.id });
            onClose();
          },
        };
      });

    const tagItems: PaletteItem[] = tags
      .filter((t) => !q || t.name.toLowerCase().includes(q))
      .map((t) => {
        const pal = getPageColor(t.color, isDark);
        return {
          id: `tag-${t.id}`,
          group: 'Tags',
          title: `#${t.name}`,
          icon: <Hash className="h-4 w-4" style={{ color: pal.text }} />,
          onSelect: () => {
            onSelectView({ kind: 'tag', tagId: t.id });
            onClose();
          },
        };
      });

    if (q) {
      list.push(
        ...noteItems,
        ...pageItems,
        ...tagItems,
        ...actions.filter((a) => a.title.toLowerCase().includes(q)),
        ...views.filter((v) => v.title.toLowerCase().includes(q))
      );
    } else {
      list.push(...actions, ...noteItems, ...pageItems, ...tagItems, ...views);
    }

    return list;
  }, [query, notes, pages, tags, isDark, onClose, onSelectNote, onSelectView, onCreateNote, onCreatePage, onToggleTheme, onToggleFocus]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  if (!open) return null;

  let lastGroup = '';

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick switcher"
    >
      <div
        className="animate-scale-in w-full max-w-xl overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div
          className="flex items-center gap-3 border-b px-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a note, page, tag, or action…"
            className="h-13 flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--ink)' }}
          />
          <kbd
            className="rounded border px-1.5 py-0.5 text-[10px] font-medium"
            style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            Esc
          </kbd>
        </div>

        <div className="folio-scroll max-h-[380px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
              No matches for “{query}”
            </p>
          ) : (
            items.map((item, idx) => {
              const showHeader = item.group !== lastGroup;
              lastGroup = item.group;
              const active = idx === activeIndex;

              return (
                <div key={item.id}>
                  {showHeader && (
                    <div
                      className="px-2.5 pb-1 pt-2.5 text-[10.5px] font-semibold tracking-wider uppercase"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: 'var(--bg-hover)',
                        color: active ? 'var(--accent)' : 'var(--ink-muted)',
                      }}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{item.title}</div>
                      {item.subtitle && (
                        <div
                          className="truncate text-xs"
                          style={{ color: 'var(--ink-muted)' }}
                        >
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
