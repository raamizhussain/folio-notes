import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Bold,
  Check,
  CheckSquare,
  ChevronLeft,
  Code,
  Columns2,
  Download,
  Eye,
  EyeOff,
  Feather,
  Hash,
  Heading1,
  Heading2,
  Heading3,
  History,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Pin,
  Plus,
  Quote,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { getPageColor } from '../lib/constants';
import {
  formatFullDate,
  getReadingTimeLabel,
  getWordCount,
  toggleMarkdownCheckbox,
} from '../lib/format';
import { PageIconGlyph } from './Icons';
import type { EditorViewMode, Note, Page, SaveState, Tag } from '../types';

interface SlashCommand {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  apply: 'prefix' | 'block' | 'image';
  value: string;
}

const SLASH_COMMANDS: SlashCommand[] = [
  { id: 'h1', label: 'Heading 1', hint: '# Large title', icon: Heading1, apply: 'prefix', value: '# ' },
  { id: 'h2', label: 'Heading 2', hint: '## Section', icon: Heading2, apply: 'prefix', value: '## ' },
  { id: 'h3', label: 'Heading 3', hint: '### Subsection', icon: Heading3, apply: 'prefix', value: '### ' },
  { id: 'todo', label: 'Checklist', hint: '- [ ] Task item', icon: CheckSquare, apply: 'prefix', value: '- [ ] ' },
  { id: 'bullet', label: 'Bullet list', hint: '- List item', icon: List, apply: 'prefix', value: '- ' },
  { id: 'number', label: 'Numbered list', hint: '1. Ordered item', icon: ListOrdered, apply: 'prefix', value: '1. ' },
  { id: 'quote', label: 'Quote', hint: '> Callout quote', icon: Quote, apply: 'prefix', value: '> ' },
  { id: 'code', label: 'Code block', hint: '``` snippet', icon: Code, apply: 'block', value: '```\n\n```' },
  {
    id: 'table',
    label: 'Table',
    hint: 'Markdown table',
    icon: Table,
    apply: 'block',
    value: '| Column A | Column B |\n| --- | --- |\n| Value 1 | Value 2 |',
  },
  { id: 'divider', label: 'Divider', hint: '--- horizontal line', icon: Minus, apply: 'block', value: '---' },
  { id: 'image', label: 'Image', hint: 'Upload & embed image', icon: ImagePlus, apply: 'image', value: '' },
];

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export function NoteEditor({
  note,
  pages,
  allTags,
  saveState,
  isDark,
  sidebarCollapsed,
  focusMode,
  canCreateNote,
  titleInputRef,
  onChangeTitle,
  onChangeContent,
  onChangeTags,
  onCreateTag,
  onMoveToPage,
  onTogglePin,
  onToggleHidden,
  onOpenLockModal,
  onLockNoteNow,
  onNoteUnlocked,
  onOpenHistory,
  onDeleteNote,
  onRetrySave,
  onToggleSidebar,
  onToggleFocusMode,
  onBackToList,
  onCreateNote,
  onCreatePage,
  onNotify,
}: {
  note: Note | null;
  pages: Page[];
  allTags: Tag[];
  saveState: SaveState;
  isDark: boolean;
  sidebarCollapsed: boolean;
  focusMode: boolean;
  canCreateNote: boolean;
  titleInputRef: React.RefObject<HTMLTextAreaElement | null>;
  onChangeTitle: (value: string) => void;
  onChangeContent: (value: string) => void;
  onChangeTags: (tagIds: string[]) => void;
  onCreateTag: (name: string) => Promise<Tag | null>;
  onMoveToPage: (pageId: string) => void;
  onTogglePin: () => void;
  onToggleHidden: () => void;
  onOpenLockModal: () => void;
  onLockNoteNow: () => void;
  onNoteUnlocked: (note: Note) => void;
  onOpenHistory: () => void;
  onDeleteNote: () => void;
  onRetrySave: () => void;
  onToggleSidebar: () => void;
  onToggleFocusMode: () => void;
  onBackToList: () => void;
  onCreateNote: () => void;
  onCreatePage: () => void;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [editorMode, setEditorMode] = useState<EditorViewMode>('write');
  const [menuOpen, setMenuOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [dragOverEditor, setDragOverEditor] = useState(false);

  // Tag picker state
  const [addingTag, setAddingTag] = useState(false);
  const [tagInput, setTagInput] = useState('');

  // Slash command menu state
  const [slashState, setSlashState] = useState<{
    open: boolean;
    slashIndex: number;
    query: string;
    activeIdx: number;
  }>({ open: false, slashIndex: -1, query: '', activeIdx: 0 });

  // Locked note unlock state
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Resize textarea WITHOUT letting the browser clamp/jump the scroll position
  const resizeTextareaPreservingScroll = (
    el: HTMLTextAreaElement | null,
    minHeight: number
  ) => {
    if (!el) return;
    const scroller = scrollContainerRef.current;
    const prevScrollTop = scroller ? scroller.scrollTop : 0;

    // Temporarily keep parent scrollHeight anchored by avoiding collapse flicker
    el.style.height = '0px';
    const nextHeight = Math.max(el.scrollHeight, minHeight);
    el.style.height = `${nextHeight}px`;

    if (scroller && scroller.scrollTop !== prevScrollTop) {
      scroller.scrollTop = prevScrollTop;
    }
  };

  useLayoutEffect(() => {
    resizeTextareaPreservingScroll(titleInputRef.current, 0);
  }, [note?.id, note?.title, editorMode, titleInputRef]);

  useLayoutEffect(() => {
    resizeTextareaPreservingScroll(bodyRef.current, 320);
  }, [note?.id, note?.content, editorMode]);

  useEffect(() => {
    setUnlockPassword('');
    setUnlockError('');
    setMenuOpen(false);
    setAddingTag(false);
    setSlashState({ open: false, slashIndex: -1, query: '', activeIdx: 0 });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    if (note && !note.title && !note.content && !note.isLocked) {
      setEditorMode('write');
    }
  }, [note?.id]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const filteredSlash = useMemo(() => {
    const q = slashState.query.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
  }, [slashState.query]);

  // Empty state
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
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <Plus className="h-4 w-4" />
          {canCreateNote ? 'New note' : 'New page'}
        </button>
      </main>
    );
  }

  // Locked note unlock screen
  if (note.isLocked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      setUnlockError('');
      if (!unlockPassword) {
        setUnlockError('Please enter the password.');
        return;
      }
      setUnlocking(true);
      try {
        const { note: unlocked } = await api.notes.unlock(note.id, unlockPassword);
        setUnlockPassword('');
        onNoteUnlocked(unlocked);
      } catch (err) {
        setUnlockError(
          err instanceof Error ? err.message : 'Incorrect password.'
        );
      } finally {
        setUnlocking(false);
      }
    };

    return (
      <main
        className="flex h-full flex-1 flex-col"
        style={{ backgroundColor: 'var(--bg)' }}
      >
        <header
          className="flex h-14 shrink-0 items-center justify-between border-b px-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-medium md:hidden"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <ChevronLeft className="h-4 w-4" />
            Notes
          </button>
          <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
            Protected note
          </span>
          <button
            type="button"
            onClick={onDeleteNote}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="Move note to Trash"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-1 items-center justify-center p-6">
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
              <Lock className="h-5 w-5" />
            </div>
            <h2
              className="font-serif-editorial text-2xl font-medium"
              style={{ color: 'var(--ink)' }}
            >
              {note.title.trim() || 'Untitled note'}
            </h2>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
              Enter this note&apos;s password to read and edit.
            </p>
            <form onSubmit={handleUnlock} className="mt-5 space-y-3">
              <input
                type="password"
                autoFocus
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="Note password"
                className="h-11 w-full rounded-xl border px-3.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-soft)]"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
              {unlockError && (
                <p className="text-xs" style={{ color: 'var(--danger)' }}>
                  {unlockError}
                </p>
              )}
              <button
                type="submit"
                disabled={unlocking}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-sm font-medium disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                {unlocking && <Loader2 className="h-4 w-4 animate-spin" />}
                Unlock note
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const currentPage = pages.find((p) => p.id === note.pageId) ?? null;
  const pagePalette = currentPage ? getPageColor(currentPage.color, isDark) : null;
  const words = getWordCount(`${note.title}\n${note.content}`);
  const charCount = note.content.length;

  const insertAtCursor = (snippet: string, moveCursorOffset = 0) => {
    const el = bodyRef.current;
    const start = el ? el.selectionStart : note.content.length;
    const end = el ? el.selectionEnd : note.content.length;
    const next = note.content.slice(0, start) + snippet + note.content.slice(end);
    onChangeContent(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = start + snippet.length + moveCursorOffset;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleImageFile = async (file: File) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      onNotify('Only PNG, JPEG, WebP, or GIF images are supported.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify('Images must be 2 MB or smaller.', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const dataBase64 = await fileToBase64(file);
      const { attachment } = await api.attachments.upload({
        noteId: note.id,
        filename: file.name || 'image.png',
        mimeType: file.type,
        dataBase64,
      });
      const alt = attachment.filename.replace(/\.[^.]+$/, '').replace(/[\[\]]/g, '');
      insertAtCursor(`\n![${alt}](${attachment.url})\n`);
      onNotify('Image uploaded and embedded.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to upload image.',
        'error'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const executeSlashCommand = (cmd: SlashCommand) => {
    const el = bodyRef.current;
    const cursorPos = el ? el.selectionStart : note.content.length;
    const fromIdx = slashState.slashIndex >= 0 ? slashState.slashIndex : cursorPos;

    if (cmd.apply === 'image') {
      const cleaned =
        note.content.slice(0, fromIdx) + note.content.slice(cursorPos);
      onChangeContent(cleaned);
      setSlashState({ open: false, slashIndex: -1, query: '', activeIdx: 0 });
      imageInputRef.current?.click();
      return;
    }

    const insertion = cmd.apply === 'prefix' ? cmd.value : `${cmd.value}\n`;
    const next =
      note.content.slice(0, fromIdx) + insertion + note.content.slice(cursorPos);
    onChangeContent(next);
    setSlashState({ open: false, slashIndex: -1, query: '', activeIdx: 0 });

    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos =
        cmd.id === 'code'
          ? fromIdx + 4
          : fromIdx + insertion.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleBodyChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursor = e.target.selectionStart;
    onChangeContent(val);

    // Detect slash command right before cursor
    const textBefore = val.slice(0, cursor);
    const match = textBefore.match(/(^|\s)\/([a-zA-Z0-9]*)$/);
    if (match) {
      const slashIndex = cursor - match[2].length - 1;
      setSlashState({
        open: true,
        slashIndex,
        query: match[2],
        activeIdx: 0,
      });
    } else if (slashState.open) {
      setSlashState({ open: false, slashIndex: -1, query: '', activeIdx: 0 });
    }
  };

  const applyWrap = (before: string, after = before, placeholder = 'text') => {
    const el = bodyRef.current;
    if (!el) return;
    if (editorMode === 'preview') setEditorMode('write');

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
      el.setSelectionRange(
        start + before.length,
        start + before.length + inner.length
      );
    });
  };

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

    onChangeContent(
      content.slice(0, lineStart) + updatedBlock + content.slice(lineEnd)
    );
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + updatedBlock.length);
    });
  };

  const handleBodyKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;

    // Navigate slash menu if open
    if (slashState.open && filteredSlash.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashState((s) => ({
          ...s,
          activeIdx: (s.activeIdx + 1) % filteredSlash.length,
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashState((s) => ({
          ...s,
          activeIdx:
            (s.activeIdx - 1 + filteredSlash.length) % filteredSlash.length,
        }));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        executeSlashCommand(filteredSlash[slashState.activeIdx] || filteredSlash[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashState({ open: false, slashIndex: -1, query: '', activeIdx: 0 });
        return;
      }
    }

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

    if (e.key === 'Tab') {
      e.preventDefault();
      const start = el.selectionStart;
      const end = el.selectionEnd;
      onChangeContent(
        note.content.slice(0, start) + '  ' + note.content.slice(end)
      );
      requestAnimationFrame(() => el.setSelectionRange(start + 2, start + 2));
      return;
    }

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
          onChangeContent(note.content.slice(0, lineStart) + note.content.slice(start));
          requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${taskMatch[1].replace(/\[[ xX]\]/, '[ ]')}`;
          onChangeContent(note.content.slice(0, start) + prefix + note.content.slice(start));
          requestAnimationFrame(() => el.setSelectionRange(start + prefix.length, start + prefix.length));
        }
        return;
      }

      if (bulletMatch) {
        e.preventDefault();
        if (!bulletMatch[2].trim()) {
          onChangeContent(note.content.slice(0, lineStart) + note.content.slice(start));
          requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${bulletMatch[1]}`;
          onChangeContent(note.content.slice(0, start) + prefix + note.content.slice(start));
          requestAnimationFrame(() => el.setSelectionRange(start + prefix.length, start + prefix.length));
        }
        return;
      }

      if (numMatch) {
        e.preventDefault();
        if (!numMatch[4].trim()) {
          onChangeContent(note.content.slice(0, lineStart) + note.content.slice(start));
          requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
        } else {
          const prefix = `\n${numMatch[1]}${Number(numMatch[2]) + 1}${numMatch[3]}`;
          onChangeContent(note.content.slice(0, start) + prefix + note.content.slice(start));
          requestAnimationFrame(() => el.setSelectionRange(start + prefix.length, start + prefix.length));
        }
      }
    }
  };

  const handleDownloadMarkdown = () => {
    const safeTitle = (note.title.trim() || 'untitled-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    const body = note.title.trim()
      ? `# ${note.title.trim()}\n\n${note.content}`
      : note.content;
    const blob = new Blob([body], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle || 'note'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const handleAttachExistingOrNewTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagInput.trim().replace(/^#+/, '').toLowerCase();
    if (!cleaned) {
      setAddingTag(false);
      return;
    }
    const existing = allTags.find((t) => t.name.toLowerCase() === cleaned);
    if (existing) {
      if (!note.tags.some((t) => t.id === existing.id)) {
        onChangeTags([...note.tags.map((t) => t.id), existing.id]);
      }
      setTagInput('');
      setAddingTag(false);
      return;
    }
    const created = await onCreateTag(cleaned);
    if (created) {
      onChangeTags([...note.tags.map((t) => t.id), created.id]);
    }
    setTagInput('');
    setAddingTag(false);
  };

  const availableTagSuggestions = allTags.filter(
    (t) =>
      !note.tags.some((nt) => nt.id === t.id) &&
      (!tagInput.trim() || t.name.includes(tagInput.trim().toLowerCase()))
  );

  let checkboxRenderCounter = 0;

  const renderMarkdownPreview = () => (
    <article>
      <h1
        className="font-serif-editorial text-[2rem] leading-[1.2] font-medium tracking-tight sm:text-[2.35rem]"
        style={{ color: note.title.trim() ? 'var(--ink)' : 'var(--ink-muted)' }}
      >
        {note.title.trim() || 'Untitled'}
      </h1>
      <div className="my-5 h-px w-16" style={{ backgroundColor: 'var(--border)' }} />
      {note.content.trim() ? (
        <div className="prose-folio">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ ...props }) => (
                <a {...props} target="_blank" rel="noopener noreferrer" />
              ),
              input: ({ type, checked, ...props }) => {
                if (type !== 'checkbox') return <input type={type} {...props} />;
                const idx = checkboxRenderCounter++;
                return (
                  <input
                    type="checkbox"
                    checked={Boolean(checked)}
                    onChange={() =>
                      onChangeContent(toggleMarkdownCheckbox(note.content, idx))
                    }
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
        <p className="text-sm italic" style={{ color: 'var(--ink-muted)' }}>
          This note is empty. Switch to Write to add content.
        </p>
      )}
    </article>
  );

  return (
    <main
      className="relative flex h-full min-w-0 flex-1 flex-col"
      style={{ backgroundColor: 'var(--bg)' }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOverEditor(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOverEditor(false);
      }}
      onDrop={(e) => {
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length > 0 && files[0].type.startsWith('image/')) {
          e.preventDefault();
          setDragOverEditor(false);
          void handleImageFile(files[0]);
        } else {
          setDragOverEditor(false);
        }
      }}
    >
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImageFile(f);
        }}
      />

      {/* Top toolbar */}
      <header
        className="pt-safe flex min-h-14 shrink-0 items-center justify-between gap-2 border-b px-2.5 sm:px-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex min-w-0 items-center gap-1.5 py-2 sm:gap-2">
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex h-9 items-center gap-0.5 rounded-lg pr-2 pl-1 text-[13px] font-medium transition-colors hover:bg-[var(--bg-hover)] md:hidden"
            style={{ color: 'var(--ink-secondary)' }}
            aria-label="Back to notes list"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Notes</span>
          </button>

          <button
            type="button"
            onClick={onToggleSidebar}
            className="hidden h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] lg:flex"
            style={{
              color: sidebarCollapsed && !focusMode ? 'var(--accent)' : 'var(--ink-muted)',
              backgroundColor: sidebarCollapsed && !focusMode ? 'var(--accent-soft)' : 'transparent',
            }}
            title={
              sidebarCollapsed || focusMode
                ? 'Show pages sidebar (⌘\\)'
                : 'Hide pages sidebar (⌘\\)'
            }
            aria-label={
              sidebarCollapsed || focusMode
                ? 'Show pages sidebar'
                : 'Hide pages sidebar'
            }
          >
            {sidebarCollapsed || focusMode ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleFocusMode}
            className="hidden h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] md:flex"
            style={{
              color: focusMode ? 'var(--accent)' : 'var(--ink-muted)',
              backgroundColor: focusMode ? 'var(--accent-soft)' : 'transparent',
            }}
            title={focusMode ? 'Exit focus mode (Esc)' : 'Focus mode — hide both sidebars'}
            aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
          >
            {focusMode ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          {pages.length > 0 && !note.isHidden && (
            <div
              className="flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: pagePalette ? pagePalette.softBg : 'var(--bg-hover)',
                color: pagePalette ? pagePalette.text : 'var(--ink-secondary)',
              }}
            >
              {currentPage && (
                <PageIconGlyph icon={currentPage.icon} className="h-3.5 w-3.5 shrink-0" />
              )}
              <select
                value={note.pageId}
                onChange={(e) => onMoveToPage(e.target.value)}
                aria-label="Move note to page"
                className="max-w-[120px] cursor-pointer truncate bg-transparent text-xs font-medium outline-none sm:max-w-[160px]"
                style={{ color: 'inherit' }}
              >
                {pages.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--ink)' }}
                  >
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {note.isHidden && (
            <span
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <EyeOff className="h-3 w-3" />
              Hidden
            </span>
          )}

          <div className="hidden items-center gap-1.5 text-xs sm:flex">
            {uploadingImage ? (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
                <Loader2 className="h-3 w-3 animate-spin" />
                Uploading…
              </span>
            ) : saveState === 'saving' ? (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving…
              </span>
            ) : saveState === 'saved' ? (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
                <Check className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                Saved
              </span>
            ) : saveState === 'error' ? (
              <button
                type="button"
                onClick={onRetrySave}
                className="inline-flex items-center gap-1 font-medium hover:underline"
                style={{ color: 'var(--danger)' }}
              >
                <AlertCircle className="h-3 w-3" />
                Retry save
              </button>
            ) : null}
          </div>
        </div>

        {/* Right controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Write / Split / Preview */}
          <div
            className="flex items-center rounded-xl border p-0.5"
            style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--border)' }}
          >
            {(
              [
                { id: 'write', icon: PenLine, label: 'Write', hideMobile: false },
                { id: 'split', icon: Columns2, label: 'Split', hideMobile: true },
                { id: 'preview', icon: Eye, label: 'Preview', hideMobile: false },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              const active = editorMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setEditorMode(m.id)}
                  className={`${m.hideMobile ? 'hidden xl:inline-flex' : 'inline-flex'} h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-all`}
                  style={{
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                    boxShadow: active ? 'var(--shadow-card)' : 'none',
                  }}
                  title={m.label}
                  aria-pressed={active}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>

          {!note.isHidden && (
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
          )}

          {/* Note actions overflow menu */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="More note actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                className="animate-scale-in absolute right-0 top-10 z-30 w-52 rounded-xl border p-1.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenHistory();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--ink)' }}
                >
                  <History className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
                  Version history
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenLockModal();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--ink)' }}
                >
                  <Lock className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
                  {note.hasPassword ? 'Manage note password' : 'Lock with password'}
                </button>
                {note.hasPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLockNoteNow();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--ink)' }}
                  >
                    <Lock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    Lock note now
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleHidden();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--ink)' }}
                >
                  <EyeOff className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
                  {note.isHidden ? 'Remove from Vault' : 'Hide in Vault'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--ink)' }}
                >
                  <Download className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
                  Download as .md
                </button>
                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDeleteNote();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[var(--danger-soft)]"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Move to Trash
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Formatting bar (Desktop top position) */}
      {editorMode !== 'preview' && (
        <div
          className="hidden shrink-0 items-center justify-center border-b px-4 py-1.5 sm:flex"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
            {[
              { label: 'Heading', icon: Heading2, action: () => applyLinePrefix('## ') },
              { label: 'Subheading', icon: Heading3, action: () => applyLinePrefix('### ') },
              { label: 'Bold (⌘B)', icon: Bold, action: () => applyWrap('**', '**', 'bold text') },
              { label: 'Italic (⌘I)', icon: Italic, action: () => applyWrap('*', '*', 'italic text') },
              { label: 'Bullet list', icon: List, action: () => applyLinePrefix('- ') },
              { label: 'Checklist', icon: CheckSquare, action: () => applyLinePrefix('- [ ] ') },
              { label: 'Quote', icon: Quote, action: () => applyLinePrefix('> ') },
              { label: 'Inline code', icon: Code, action: () => applyWrap('`', '`', 'code') },
              {
                label: 'Divider',
                icon: Minus,
                action: () => insertAtCursor('\n\n---\n\n'),
              },
              {
                label: 'Insert image',
                icon: ImagePlus,
                action: () => imageInputRef.current?.click(),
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
            <span
              className="ml-2 hidden text-[10.5px] md:inline"
              style={{ color: 'var(--ink-muted)' }}
            >
              Type <kbd className="rounded border px-1" style={{ borderColor: 'var(--border)' }}>/</kbd> for commands
            </span>
          </div>
        </div>
      )}

      {/* Drag image overlay */}
      {dragOverEditor && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[var(--accent-soft)] backdrop-blur-[1px]">
          <div
            className="rounded-2xl border-2 border-dashed px-8 py-6 text-center"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent)',
              color: 'var(--ink)',
            }}
          >
            <ImagePlus className="mx-auto mb-2 h-7 w-7" style={{ color: 'var(--accent)' }} />
            <p className="text-sm font-medium">Drop image to embed in note</p>
          </div>
        </div>
      )}

      {/* Paper Canvas */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {editorMode === 'split' ? (
          <div className="grid h-full w-full grid-cols-2 divide-x" style={{ borderColor: 'var(--border-subtle)' }}>
            <div
              ref={scrollContainerRef}
              className="folio-scroll h-full overflow-y-auto px-6 pb-[55vh] pt-8"
              style={{ overflowAnchor: 'none' }}
            >
              <textarea
                ref={titleInputRef}
                rows={1}
                value={note.title}
                maxLength={200}
                onChange={(e) => onChangeTitle(e.target.value)}
                placeholder="Untitled"
                className="font-serif-editorial w-full resize-none overflow-hidden bg-transparent text-3xl font-medium tracking-tight outline-none placeholder:opacity-35"
                style={{ color: 'var(--ink)' }}
              />
              <div className="my-4 h-px w-14" style={{ backgroundColor: 'var(--border)' }} />
              <textarea
                ref={bodyRef}
                value={note.content}
                onChange={handleBodyChange}
                onKeyDown={handleBodyKeyDown}
                onPaste={(e) => {
                  const file = Array.from(e.clipboardData.files || []).find((f) =>
                    f.type.startsWith('image/')
                  );
                  if (file) {
                    e.preventDefault();
                    void handleImageFile(file);
                  }
                }}
                placeholder="Type here… or type / for commands"
                className="w-full resize-none overflow-hidden bg-transparent text-[15px] leading-[1.8] outline-none placeholder:opacity-40"
                style={{ color: 'var(--ink)', minHeight: '320px' }}
              />
            </div>
            <div className="folio-scroll h-full overflow-y-auto px-7 pb-[45vh] pt-8">
              {renderMarkdownPreview()}
            </div>
          </div>
        ) : (
          <div
            ref={scrollContainerRef}
            className="folio-scroll flex-1 overflow-y-auto"
            style={{ overflowAnchor: 'none' }}
          >
            <div className="mx-auto w-full max-w-[740px] px-5 pb-[55vh] pt-7 sm:px-10 sm:pt-12">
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
                    className="font-serif-editorial w-full resize-none overflow-hidden bg-transparent text-[1.75rem] leading-[1.2] font-medium tracking-tight outline-none placeholder:opacity-35 sm:text-[2.35rem]"
                    style={{ color: 'var(--ink)' }}
                  />

                  {/* Tags row */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {note.tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--bg-sidebar)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <Hash className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
                        {tag.name}
                        <button
                          type="button"
                          onClick={() =>
                            onChangeTags(
                              note.tags
                                .filter((t) => t.id !== tag.id)
                                .map((t) => t.id)
                            )
                          }
                          className="ml-0.5 rounded-full hover:text-[var(--danger)]"
                          aria-label={`Remove tag ${tag.name}`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}

                    {addingTag ? (
                      <form onSubmit={handleAttachExistingOrNewTag} className="relative">
                        <input
                          type="text"
                          autoFocus
                          maxLength={32}
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setTagInput('');
                              setAddingTag(false);
                            }
                          }}
                          onBlur={() => {
                            setTimeout(() => setAddingTag(false), 140);
                          }}
                          placeholder="tag name…"
                          className="h-6 w-28 rounded-full border px-2.5 text-[11px] outline-none"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--accent)',
                            color: 'var(--ink)',
                          }}
                        />
                        {availableTagSuggestions.length > 0 && (
                          <div
                            className="absolute left-0 top-7 z-20 w-40 rounded-xl border p-1"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border)',
                              boxShadow: 'var(--shadow-float)',
                            }}
                          >
                            {availableTagSuggestions.slice(0, 6).map((sug) => (
                              <button
                                key={sug.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  onChangeTags([...note.tags.map((t) => t.id), sug.id]);
                                  setTagInput('');
                                  setAddingTag(false);
                                }}
                                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs hover:bg-[var(--bg-hover)]"
                                style={{ color: 'var(--ink)' }}
                              >
                                <Hash className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                                {sug.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingTag(true)}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        <Plus className="h-3 w-3" />
                        Add tag
                      </button>
                    )}
                  </div>

                  <div
                    className="my-5 h-px w-16"
                    style={{ backgroundColor: 'var(--border)' }}
                  />

                  <div className="relative">
                    <textarea
                      ref={bodyRef}
                      value={note.content}
                      onChange={handleBodyChange}
                      onKeyDown={handleBodyKeyDown}
                      onPaste={(e) => {
                        const file = Array.from(e.clipboardData.files || []).find((f) =>
                          f.type.startsWith('image/')
                        );
                        if (file) {
                          e.preventDefault();
                          void handleImageFile(file);
                        }
                      }}
                      placeholder="Start typing your note… or press / for commands"
                      aria-label="Note content"
                      className="w-full resize-none overflow-hidden bg-transparent text-[16px] leading-[1.78] outline-none placeholder:opacity-40 sm:text-[15.5px] sm:leading-[1.82]"
                      style={{ color: 'var(--ink)', minHeight: '300px' }}
                    />
                  </div>
                </>
              ) : (
                renderMarkdownPreview()
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating Slash Command Menu (docked cleanly above toolbar / mobile keyboard) */}
      {slashState.open && filteredSlash.length > 0 && editorMode !== 'preview' && (
        <div
          className="animate-slide-up shrink-0 border-t px-3 py-2 sm:px-5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="mx-auto max-w-[740px]">
            <div className="mb-1 flex items-center justify-between px-1">
              <span
                className="text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--ink-muted)' }}
              >
                Insert block
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  setSlashState({ open: false, slashIndex: -1, query: '', activeIdx: 0 })
                }
                className="rounded p-0.5 text-[11px]"
                style={{ color: 'var(--ink-muted)' }}
                aria-label="Close commands"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:gap-1">
              {filteredSlash.map((cmd, idx) => {
                const Icon = cmd.icon;
                const active = idx === slashState.activeIdx;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => executeSlashCommand(cmd)}
                    className="flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'var(--bg)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: 'var(--ink)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap font-medium">{cmd.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Formatting Toolbar (sits cleanly above virtual keyboard) */}
      {editorMode !== 'preview' && (
        <div
          className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-t px-2.5 py-1.5 sm:hidden"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {[
            { label: 'Heading', icon: Heading2, action: () => applyLinePrefix('## ') },
            { label: 'Bold', icon: Bold, action: () => applyWrap('**', '**', 'bold text') },
            { label: 'Italic', icon: Italic, action: () => applyWrap('*', '*', 'italic text') },
            { label: 'Checklist', icon: CheckSquare, action: () => applyLinePrefix('- [ ] ') },
            { label: 'Bullet list', icon: List, action: () => applyLinePrefix('- ') },
            { label: 'Quote', icon: Quote, action: () => applyLinePrefix('> ') },
            { label: 'Inline code', icon: Code, action: () => applyWrap('`', '`', 'code') },
            { label: 'Divider', icon: Minus, action: () => insertAtCursor('\n\n---\n\n') },
            { label: 'Insert image', icon: ImagePlus, action: () => imageInputRef.current?.click() },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={item.action}
                aria-label={item.label}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors active:bg-[var(--bg-hover)]"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <Icon className="h-4 w-4" strokeWidth={1.9} />
              </button>
            );
          })}
        </div>
      )}

      {/* Subtle status footer */}
      <footer
        className="pb-safe flex min-h-9 shrink-0 items-center justify-between border-t px-4 text-[11px] sm:px-6"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-muted)' }}
      >
        <div className="flex items-center gap-3 py-1.5 tabular-nums">
          <span>
            {words} {words === 1 ? 'word' : 'words'}
          </span>
          <span className="hidden sm:inline">
            {charCount.toLocaleString()} chars
          </span>
          <span className="hidden sm:inline">{getReadingTimeLabel(words)}</span>
        </div>

        <div className="flex items-center gap-3 py-1.5">
          <div className="sm:hidden">
            {uploadingImage ? (
              <span>Uploading…</span>
            ) : saveState === 'saving' ? (
              <span>Saving…</span>
            ) : saveState === 'error' ? (
              <button
                type="button"
                onClick={onRetrySave}
                className="font-semibold underline"
                style={{ color: 'var(--danger)' }}
              >
                Retry save
              </button>
            ) : saveState === 'saved' ? (
              <span style={{ color: 'var(--accent)' }}>Saved</span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="hidden items-center gap-1 transition-colors hover:text-[var(--ink)] sm:inline-flex"
          >
            <History className="h-3 w-3" />
            History
          </button>
          <span className="hidden truncate sm:inline">
            Updated {formatFullDate(note.updatedAt)}
          </span>
        </div>
      </footer>
    </main>
  );
}
