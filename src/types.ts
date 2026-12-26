export type PageColor =
  | 'sage'
  | 'terracotta'
  | 'amber'
  | 'slate'
  | 'plum'
  | 'ocean'
  | 'rose'
  | 'stone';

export type PageIcon =
  | 'file-text'
  | 'book-open'
  | 'sparkles'
  | 'lightbulb'
  | 'briefcase'
  | 'heart'
  | 'compass'
  | 'bookmark'
  | 'calendar'
  | 'check-square'
  | 'code'
  | 'music'
  | 'camera'
  | 'star'
  | 'coffee'
  | 'feather';

export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  hasVaultPasskey: boolean;
  createdAt: string;
}

export interface Tag {
  id: string;
  name: string;
  color: PageColor;
  noteCount?: number;
  createdAt?: string;
}

export interface Page {
  id: string;
  title: string;
  icon: PageIcon;
  color: PageColor;
  sortOrder: number;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  pageId: string;
  title: string;
  content: string;
  isPinned: boolean;
  isHidden: boolean;
  hasPassword: boolean;
  isLocked: boolean;
  tags: Tag[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteVersion {
  id: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface SessionInfo {
  id: string;
  deviceLabel: string;
  ipHint: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface TrashedPage {
  id: string;
  title: string;
  icon: PageIcon;
  color: PageColor;
  deletedAt: string;
}

export interface TrashedNote {
  id: string;
  pageId: string;
  pageTitle: string;
  pageDeleted: boolean;
  title: string;
  preview: string;
  isHidden: boolean;
  hasPassword: boolean;
  deletedAt: string;
}

export type ViewSelection =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'page'; pageId: string }
  | { kind: 'tag'; tagId: string }
  | { kind: 'hidden' }
  | { kind: 'trash' };

export type NoteSort = 'updated' | 'created' | 'title';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export type EditorViewMode = 'write' | 'split' | 'preview';

export interface ToastMessage {
  id: string;
  message: string;
  tone?: 'default' | 'success' | 'error';
}
