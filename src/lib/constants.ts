import type { PageColor, PageIcon } from '../types';

export interface ColorPaletteEntry {
  key: PageColor;
  label: string;
  dot: string;
  softBg: string;
  text: string;
}

export const PAGE_COLOR_OPTIONS: ColorPaletteEntry[] = [
  {
    key: 'sage',
    label: 'Sage',
    dot: '#3A5A4A',
    softBg: 'rgba(58, 90, 74, 0.13)',
    text: '#3A5A4A',
  },
  {
    key: 'terracotta',
    label: 'Terracotta',
    dot: '#B86245',
    softBg: 'rgba(184, 98, 69, 0.13)',
    text: '#B86245',
  },
  {
    key: 'amber',
    label: 'Amber',
    dot: '#B5832D',
    softBg: 'rgba(181, 131, 45, 0.14)',
    text: '#A0701E',
  },
  {
    key: 'ocean',
    label: 'Ocean',
    dot: '#3B6E8C',
    softBg: 'rgba(59, 110, 140, 0.13)',
    text: '#3B6E8C',
  },
  {
    key: 'plum',
    label: 'Plum',
    dot: '#73537D',
    softBg: 'rgba(115, 83, 125, 0.13)',
    text: '#73537D',
  },
  {
    key: 'rose',
    label: 'Rose',
    dot: '#A45163',
    softBg: 'rgba(164, 81, 99, 0.13)',
    text: '#A45163',
  },
  {
    key: 'slate',
    label: 'Slate',
    dot: '#51606E',
    softBg: 'rgba(81, 96, 110, 0.13)',
    text: '#51606E',
  },
  {
    key: 'stone',
    label: 'Stone',
    dot: '#7A756B',
    softBg: 'rgba(122, 117, 107, 0.14)',
    text: '#6A655C',
  },
];

const DARK_TEXT_MAP: Record<PageColor, string> = {
  sage: '#8CB8A0',
  terracotta: '#DC9277',
  amber: '#DEB566',
  ocean: '#7EB3D1',
  plum: '#B998C4',
  rose: '#D98E9E',
  slate: '#9DB0C2',
  stone: '#B5AFA4',
};

export function getPageColor(color: PageColor | string, isDark = false) {
  const entry =
    PAGE_COLOR_OPTIONS.find((c) => c.key === color) ?? PAGE_COLOR_OPTIONS[0];
  return {
    ...entry,
    text: isDark ? DARK_TEXT_MAP[entry.key] : entry.text,
  };
}

export const PAGE_ICON_OPTIONS: { key: PageIcon; label: string }[] = [
  { key: 'feather', label: 'Feather' },
  { key: 'file-text', label: 'Document' },
  { key: 'book-open', label: 'Journal' },
  { key: 'lightbulb', label: 'Ideas' },
  { key: 'sparkles', label: 'Sparkles' },
  { key: 'briefcase', label: 'Work' },
  { key: 'check-square', label: 'Tasks' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'bookmark', label: 'Bookmarks' },
  { key: 'heart', label: 'Personal' },
  { key: 'compass', label: 'Explore' },
  { key: 'code', label: 'Code' },
  { key: 'coffee', label: 'Casual' },
  { key: 'star', label: 'Favorites' },
  { key: 'music', label: 'Music' },
  { key: 'camera', label: 'Photos' },
];
