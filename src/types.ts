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
  createdAt: string;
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
  createdAt: string;
  updatedAt: string;
}

export type ViewSelection =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'page'; pageId: string };

export type NoteSort = 'updated' | 'created' | 'title';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface ToastMessage {
  id: string;
  message: string;
  tone?: 'default' | 'success' | 'error';
}
