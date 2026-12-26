import { z } from 'zod';

export const PAGE_COLORS = [
  'sage',
  'terracotta',
  'amber',
  'slate',
  'plum',
  'ocean',
  'rose',
  'stone',
];

export const PAGE_ICONS = [
  'file-text',
  'book-open',
  'sparkles',
  'lightbulb',
  'briefcase',
  'heart',
  'compass',
  'bookmark',
  'calendar',
  'check-square',
  'code',
  'music',
  'camera',
  'star',
  'coffee',
  'feather',
];

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Please enter your name.')
    .max(80, 'Name must be 80 characters or fewer.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254, 'Email is too long.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password must be 128 characters or fewer.'),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254),
  password: z.string().min(1, 'Please enter your password.').max(128),
});

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name cannot be empty.')
    .max(80, 'Name must be 80 characters or fewer.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128, 'New password must be 128 characters or fewer.'),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Please confirm your password.').max(128),
});

export const createPageSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Page title cannot be empty.')
    .max(60, 'Page title must be 60 characters or fewer.'),
  icon: z.enum(PAGE_ICONS).optional().default('file-text'),
  color: z.enum(PAGE_COLORS).optional().default('sage'),
});

export const updatePageSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Page title cannot be empty.')
      .max(60, 'Page title must be 60 characters or fewer.')
      .optional(),
    icon: z.enum(PAGE_ICONS).optional(),
    color: z.enum(PAGE_COLORS).optional(),
    sortOrder: z.number().int().min(0).max(100000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'No updates provided.',
  });

export const createNoteSchema = z.object({
  pageId: z.string().uuid('Invalid page ID.'),
  title: z
    .string()
    .max(200, 'Title must be 200 characters or fewer.')
    .optional()
    .default(''),
  content: z
    .string()
    .max(500000, 'Note content exceeds maximum length.')
    .optional()
    .default(''),
  isPinned: z.boolean().optional().default(false),
});

export const updateNoteSchema = z
  .object({
    pageId: z.string().uuid('Invalid page ID.').optional(),
    title: z.string().max(200, 'Title must be 200 characters or fewer.').optional(),
    content: z
      .string()
      .max(500000, 'Note content exceeds maximum length.')
      .optional(),
    isPinned: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'No updates provided.',
  });

export function isValidUuid(value) {
  return z.string().uuid().safeParse(value).success;
}

export function formatZodError(error) {
  const first = error.issues?.[0];
  return first?.message || 'Invalid request data.';
}
