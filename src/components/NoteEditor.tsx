import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Bold,
  Check,
  CheckSquare,
  ChevronLeft,
  Code,
  Eye,
  Feather,
  Heading2,
  Heading3,
  Italic,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  PenLine,
  Pin,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react';
import { getPageColor } from '../lib/constants';
import {
  formatFullDate,
  getReadingTimeLabel,
  getWordCount,
  toggleMarkdownCheckbox,
} from '../lib/format';
import { PageIconGlyph } from './Icons';
import type { Note, Page, SaveState } from '../types';

export function NoteEditor({
  note,
  pages,
  saveState,
  isDark,
  focusMode,
  canCreateNote,
  titleInputRef,
  onChangeTitle,
  onChangeContent,
  onMoveToPage,
  onTogglePin,
  onDeleteNote,
  onRetrySave,
  onToggleFocusMode,
  onBackToList,
  onCreateNote,
  onCreatePage,
}: {
  note: Note | null;
  pages: Page[];
  saveState: SaveState;
  isDark: boolean;
  focusMode: boolean;
  canCreateNote: boolean;
  titleInputRef: React.RefObject<HTMLTextAreaElement | null>;
  onChangeTitle: (value: string) => void;
  onChangeContent: (value: string) => void;
  onMoveToPage: (pageId: string) => void;
  onTogglePin: () => void;
  onDeleteNote: () => void;
  onRetrySave: () => void;
  onToggleFocusMode: () => void;
  onBackToList: () => void;
  onCreateNote: () => void;
  onCreatePage: () => void;
}) {
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize title textarea cleanly when note or title changes
  useLayoutEffect(() => {
    const el = titleInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [note?.id, note?.title, editorMode, titleInputRef]);

  // Auto-resize body textarea smoothly
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 360)}px`;
  }, [note?.id, note?.content, editorMode]);

  // Reset to write mode only if opening a completely empty new note
  useEffect(() => {
    if (note && !note.title && !note.content) {
      setEditorMode('write');
    }
  }, [note?.id]);

  // Empty state when no note is selected
  if (!note) {
    return (
      <main
        className="flex h-full flex-1 flex-col items-center justify-center px-6 text-center"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        <div
          className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border)',
            color: 'var(--accent)',
          }}
        >
          <Feather className="h-6 w-6" strokeWidth={1.6} />
        </div>
        <h2
          className="font-serif-editorial text-2xl font-medium"
          style={{ color: 'var(--ink)' }}
        >
          {canCreateNote ? 'Select a note or start fresh' : 'Create your first page'}
        </h2>
        <p
          className="mt-2 max-w-sm text-sm leading-relaxed"
          style={{ color: 'var(--ink-muted)' }}
        >
          {canCreateNote
            ? 'Every keystroke saves automatically to your database, ready wherever you sign in.'
            : 'Organize your thoughts into pages — like Journal, Work, or Ideas — and start typing.'}
        </p>
        <button
          type="button"
          onClick={canCreateNote ? onCreateNote : onCreatePage}
          className="mt-6 inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-opacity hover:opacity-92"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-ink)',
          }}
        >
          <Plus className="h-4 w-4" />
          {canCreateNote ? 'New note' : 'New page'}
        </button>
      </main>
    );
  }

  const currentPage = pages.find((p) => p.id === note.pageId) ?? null;
  const pagePalette = currentPage
    ? getPageColor(currentPage.color, isDark)
    : null;

  const words = getWordCount(`${note.title}\n${note.content}`);
  const charCount = note.content.length;

  // Apply inline markdown formatting around the current selection in the textarea
  const applyWrap = (before: string, after = before, placeholder = 'text') => {
    const el = bodyRef.current;
    if (!el) return;
    if (editorMode !== 'write') setEditorMode('write');

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = note.content.slice(start, end);
    const inner = selected || placeholder;
    const nextContent =
      note.content.slice(0, start) +
      before +
      inner +
      after +
      note.content.slice(end);

    onChangeContent(nextContent);

    requestAnimationFrame(() => {
      el.focus();
      const selStart = start + before.length;
      const selEnd = selStart + inner.length;
      el.setSelectionRange(selStart, selEnd);
    });
  };

  // Prefix the current line(s) with markdown syntax (heading, bullet, checklist, quote)
  const applyLinePrefix = (prefix: string) => {
    const el = bodyRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const content = note.content;

    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = content.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;

    const block = content.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const allPrefixed = lines.every((l) => l.startsWith(prefix));
    const updatedBlock = lines
      .map((l) => (allPrefixed ? l.slice(prefix.length) : `${prefix}${l}`))
      .join('\n');

    const nextContent =
      content.slice(0, lineStart) + updatedBlock + content.slice(lineEnd);
    onChangeContent(nextContent);

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        lineStart,
        lineStart + updatedBlock.length
      );
    });
  };

  const insertDivider = () => {
    const el = bodyRef.current;
    if (!el) return;
    const pos = el.selectionStart;
    const before = note.content.slice(0, pos);
    const after = note.content.slice(el.selectionEnd);
    const insertion = `${before && !before.endsWith('\n\n') ? '\n\n' : ''}---\n\n`;
    onChangeContent(before + insertion + after);
    requestAnimationFrame(() => {
      el.focus();
      const nextPos = before.length + insertion.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleBodyKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;

    // Formatting shortcuts
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        applyWrap('**', '**', 'bold text');
        return;
      }
      if (key === 'i') {
        e.preventDefault();
        applyWrap('*', '*', 'italic text');
        return;
      }
    }

    // Tab inserts 2 spaces instead of jumping focus away
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next =
        note.content.slice(0, start) + '  ' + note.content.slice(end);
      onChangeContent(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
      return;
    }

    // Smart list continuation on Enter
    if (e.key === 'Enter' && !e.shiftKey) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (start !== end) return;

      const lineStart = note.content.lastIndexOf('\n', start - 1) + 1;
      const currentLine = note.content.slice(lineStart, start);

      const taskMatch = currentLine.match(/^(\s*[-*+]\s+\[[ xX]\]\s)(.*)$/);
      const bulletMatch = currentLine.match(/^(\s*[-*+]\s)(.*)$/);
      const numMatch = currentLine.match(/^(\s*)(\d+)(\.\s)(.*)$/);

      if (taskMatch) {
        e.preventDefault();
        if (!taskMatch[2].trim()) {
          const next = note.content.slice(0, lineStart) + note.content.slice(start);
          onChangeContent(next);
          requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${taskMatch[1].replace(/\[[ xX]\]/, '[ ]')}`;
          const next = note.content.slice(0, start) + prefix + note.content.slice(start);
          onChangeContent(next);
          requestAnimationFrame(() =>
            el.setSelectionRange(start + prefix.length, start + prefix.length)
          );
        }
        return;
      }

      if (bulletMatch) {
        e.preventDefault();
        if (!bulletMatch[2].trim()) {
          const next = note.content.slice(0, lineStart) + note.content.slice(start);
          onChangeContent(next);
          requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${bulletMatch[1]}`;
          const next = note.content.slice(0, start) + prefix + note.content.slice(start);
          onChangeContent(next);
          requestAnimationFrame(() =>
            el.setSelectionRange(start + prefix.length, start + prefix.length)
          );
        }
        return;
      }

      if (numMatch) {
        e.preventDefault();
        if (!numMatch[4].trim()) {
          const next = note.content.slice(0, lineStart) + note.content.slice(start);
          onChangeContent(next);
          requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${numMatch[1]}${Number(numMatch[2]) + 1}${numMatch[3]}`;
          const next = note.content.slice(0, start) + prefix + note.content.slice(start);
          onChangeContent(next);
          requestAnimationFrame(() =>
            el.setSelectionRange(start + prefix.length, start + prefix.length)
          );
        }
      }
    }
  };

  // Track rendered checkbox indices inside Preview mode so clicks toggle the exact task item
  let checkboxRenderCounter = 0;

  return (
    <main
      className="flex h-full min-w-0 flex-1 flex-col"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {/* Top toolbar */}
      <header
        className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {/* Mobile back button */}
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] md:hidden"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="Back to notes list"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Notes</span>
          </button>

          {/* Focus mode toggle (desktop) */}
          <button
            type="button"
            onClick={onToggleFocusMode}
            className="hidden h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] md:flex"
            style={{
              color: focusMode ? 'var(--accent)' : 'var(--ink-muted)',
              backgroundColor: focusMode ? 'var(--accent-soft)' : 'transparent',
            }}
            title={focusMode ? 'Exit focus mode (Esc)' : 'Focus mode'}
            aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
          >
            {focusMode ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          {/* Page breadcrumb / move-to-page selector */}
          {pages.length > 0 && (
            <div
              className="flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: pagePalette ? pagePalette.softBg : 'var(--bg-hover)',
                color: pagePalette ? pagePalette.text : 'var(--ink-secondary)',
              }}
            >
              {currentPage && (
                <PageIconGlyph
                  icon={currentPage.icon}
                  className="h-3.5 w-3.5 shrink-0"
                />
              )}
              <select
                value={note.pageId}
                onChange={(e) => onMoveToPage(e.target.value)}
                aria-label="Move note to page"
                title="Move note to another page"
                className="max-w-[140px] cursor-pointer truncate bg-transparent text-xs font-medium outline-none sm:max-w-[180px]"
                style={{ color: 'inherit' }}
              >
                {pages.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--ink)',
                    }}
                  >
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Save status indicator */}
          <div className="hidden items-center gap-1.5 text-xs sm:flex">
            {saveState === 'saving' && (
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--ink-muted)' }}
              >
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving…
              </span>
            )}
            {saveState === 'saved' && (
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--ink-muted)' }}
              >
                <Check className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                Saved
              </span>
            )}
            {saveState === 'error' && (
              <button
                type="button"
                onClick={onRetrySave}
                className="inline-flex items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--danger)' }}
              >
                <AlertCircle className="h-3 w-3" />
                Retry save
              </button>
            )}
          </div>
        </div>

        {/* Right controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Write / Preview toggle */}
          <div
            className="flex items-center rounded-xl border p-0.5"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border)',
            }}
          >
            <button
              type="button"
              onClick={() => setEditorMode('write')}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-all"
              style={{
                backgroundColor:
                  editorMode === 'write' ? 'var(--bg-elevated)' : 'transparent',
                color:
                  editorMode === 'write' ? 'var(--ink)' : 'var(--ink-muted)',
                boxShadow:
                  editorMode === 'write' ? 'var(--shadow-card)' : 'none',
              }}
              aria-pressed={editorMode === 'write'}
            >
              <PenLine className="h-3 w-3" />
              <span className="hidden sm:inline">Write</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorMode('preview')}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-all"
              style={{
                backgroundColor:
                  editorMode === 'preview' ? 'var(--bg-elevated)' : 'transparent',
                color:
                  editorMode === 'preview' ? 'var(--ink)' : 'var(--ink-muted)',
                boxShadow:
                  editorMode === 'preview' ? 'var(--shadow-card)' : 'none',
              }}
              aria-pressed={editorMode === 'preview'}
            >
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Preview</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onTogglePin}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
            style={{
              color: note.isPinned ? 'var(--accent)' : 'var(--ink-muted)',
              backgroundColor: note.isPinned ? 'var(--accent-soft)' : 'transparent',
            }}
            title={note.isPinned ? 'Unpin note' : 'Pin note'}
            aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
          >
            <Pin className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onDeleteNote}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
            style={{ color: 'var(--ink-muted)' }}
            title="Delete note"
            aria-label="Delete note"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Subtle formatting bar (Write mode) */}
      {editorMode === 'write' && (
        <div
          className="flex shrink-0 items-center justify-center border-b px-4 py-1.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="folio-scroll flex items-center gap-0.5 overflow-x-auto">
            {[
              {
                label: 'Heading',
                icon: Heading2,
                action: () => applyLinePrefix('## '),
              },
              {
                label: 'Subheading',
                icon: Heading3,
                action: () => applyLinePrefix('### '),
              },
              {
                label: 'Bold (⌘B)',
                icon: Bold,
                action: () => applyWrap('**', '**', 'bold text'),
              },
              {
                label: 'Italic (⌘I)',
                icon: Italic,
                action: () => applyWrap('*', '*', 'italic text'),
              },
              {
                label: 'Bullet list',
                icon: List,
                action: () => applyLinePrefix('- '),
              },
              {
                label: 'Checklist',
                icon: CheckSquare,
                action: () => applyLinePrefix('- [ ] '),
              },
              {
                label: 'Quote',
                icon: Quote,
                action: () => applyLinePrefix('> '),
              },
              {
                label: 'Inline code',
                icon: Code,
                action: () => applyWrap('`', '`', 'code'),
              },
              {
                label: 'Divider',
                icon: Minus,
                action: insertDivider,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={item.action}
                  title={item.label}
                  aria-label={item.label}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink)]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.9} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Scrollable paper canvas */}
      <div className="folio-scroll flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[740px] px-6 pb-28 pt-10 sm:px-10 sm:pt-12">
          {editorMode === 'write' ? (
            <>
              <textarea
                ref={titleInputRef}
                rows={1}
                value={note.title}
                maxLength={200}
                onChange={(e) => onChangeTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    bodyRef.current?.focus();
                  }
                }}
                placeholder="Untitled"
                aria-label="Note title"
                className="font-serif-editorial w-full resize-none overflow-hidden bg-transparent text-[2rem] leading-[1.2] font-medium tracking-tight outline-none placeholder:opacity-35 sm:text-[2.35rem]"
                style={{ color: 'var(--ink)' }}
              />

              <div
                className="my-5 h-px w-16"
                style={{ backgroundColor: 'var(--border)' }}
              />

              <textarea
                ref={bodyRef}
                value={note.content}
                onChange={(e) => onChangeContent(e.target.value)}
                onKeyDown={handleBodyKeyDown}
                placeholder="Start typing your note…"
                aria-label="Note content"
                className="w-full resize-none overflow-hidden bg-transparent text-[15.5px] leading-[1.82] outline-none placeholder:opacity-40"
                style={{
                  color: 'var(--ink)',
                  minHeight: '360px',
                }}
              />
            </>
          ) : (
            <article>
              <h1
                className="font-serif-editorial text-[2rem] leading-[1.2] font-medium tracking-tight sm:text-[2.35rem]"
                style={{
                  color: note.title.trim() ? 'var(--ink)' : 'var(--ink-muted)',
                }}
              >
                {note.title.trim() || 'Untitled'}
              </h1>

              <div
                className="my-5 h-px w-16"
                style={{ backgroundColor: 'var(--border)' }}
              />

              {note.content.trim() ? (
                <div className="prose-folio">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ ...props }) => (
                        <a
                          {...props}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      ),
                      input: ({ type, checked, ...props }) => {
                        if (type !== 'checkbox') {
                          return <input type={type} {...props} />;
                        }
                        const idx = checkboxRenderCounter++;
                        return (
                          <input
                            type="checkbox"
                            checked={Boolean(checked)}
                            onChange={() => {
                              const next = toggleMarkdownCheckbox(
                                note.content,
                                idx
                              );
                              onChangeContent(next);
                            }}
                            aria-label={`Toggle task ${idx + 1}`}
                          />
                        );
                      },
                    }}
                  >
                    {note.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <p
                  className="text-sm italic"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  This note is empty. Switch to Write to add content.
                </p>
              )}
            </article>
          )}
        </div>
      </div>

      {/* Subtle status footer */}
      <footer
        className="flex h-9 shrink-0 items-center justify-between border-t px-4 text-[11px] sm:px-6"
        style={{
          borderColor: 'var(--border-subtle)',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            {words} {words === 1 ? 'word' : 'words'}
          </span>
          <span className="hidden sm:inline">
            {charCount.toLocaleString()} chars
          </span>
          <span className="hidden sm:inline">{getReadingTimeLabel(words)}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="sm:hidden">
            {saveState === 'saving'
              ? 'Saving…'
              : saveState === 'error'
                ? 'Save failed'
                : saveState === 'saved'
                  ? 'Saved'
                  : ''}
          </span>
          <span className="hidden truncate sm:inline">
            Updated {formatFullDate(note.updatedAt)}
          </span>
        </div>
      </footer>
    </main>
  );
}
