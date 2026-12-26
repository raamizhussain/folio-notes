import React from 'react';
import {
  Bookmark,
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  CheckSquare,
  Code2,
  Coffee,
  Compass,
  Feather,
  FileText,
  Heart,
  Lightbulb,
  Music,
  Sparkles,
  Star,
} from 'lucide-react';
import type { PageIcon } from '../types';

const ICON_COMPONENTS: Record<PageIcon, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  'file-text': FileText,
  'book-open': BookOpen,
  sparkles: Sparkles,
  lightbulb: Lightbulb,
  briefcase: Briefcase,
  heart: Heart,
  compass: Compass,
  bookmark: Bookmark,
  calendar: Calendar,
  'check-square': CheckSquare,
  code: Code2,
  music: Music,
  camera: Camera,
  star: Star,
  coffee: Coffee,
  feather: Feather,
};

export function PageIconGlyph({
  icon,
  className = 'h-4 w-4',
  strokeWidth = 1.8,
}: {
  icon: PageIcon | string;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon =
    ICON_COMPONENTS[icon as PageIcon] ?? ICON_COMPONENTS['file-text'];
  return <Icon className={className} strokeWidth={strokeWidth} />;
}

export function FolioLogo({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <rect width="32" height="32" rx="8.5" fill="var(--accent)" />
      <path
        d="M10 9.5A1.5 1.5 0 0 1 11.5 8h9A1.5 1.5 0 0 1 22 9.5v13a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 10 22.5v-13Z"
        stroke="var(--accent-ink)"
        strokeWidth="1.75"
      />
      <path
        d="M13.5 13h5M13.5 16.5h5M13.5 20h3"
        stroke="var(--accent-ink)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
