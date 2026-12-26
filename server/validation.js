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

export const ALLOWED_IMAGE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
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

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'Invalid reset token.').max(200),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128, 'New password must be 128 characters or fewer.'),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(20, 'Invalid verification token.').max(200),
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

export const vaultSetupSchema = z.object({
  passkey: z
    .string()
    .min(4, 'Passkey must be at least 4 characters.')
    .max(128, 'Passkey must be 128 characters or fewer.'),
  currentPasskey: z.string().max(128).optional(),
});

export const vaultUnlockSchema = z.object({
  passkey: z.string().min(1, 'Please enter your passkey.').max(128),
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

export const reorderPagesSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1).max(500),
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
  isHidden: z.boolean().optional().default(false),
  tagIds: z.array(z.string().uuid()).max(30).optional(),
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
    isHidden: z.boolean().optional(),
    tagIds: z.array(z.string().uuid()).max(30).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'No updates provided.',
  });

export const noteLockSchema = z.object({
  password: z
    .string()
    .min(4, 'Note password must be at least 4 characters.')
    .max(128),
  currentPassword: z.string().max(128).optional(),
});

export const noteUnlockSchema = z.object({
  password: z.string().min(1, 'Please enter the note password.').max(128),
});

export const createTagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tag name cannot be empty.')
    .max(32, 'Tag name must be 32 characters or fewer.')
    .transform((v) => v.replace(/^#+/, '').toLowerCase()),
  color: z.enum(PAGE_COLORS).optional().default('sage'),
});

export const updateTagSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Tag name cannot be empty.')
      .max(32, 'Tag name must be 32 characters or fewer.')
      .transform((v) => v.replace(/^#+/, '').toLowerCase())
      .optional(),
    color: z.enum(PAGE_COLORS).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'No updates provided.',
  });

export const uploadAttachmentSchema = z.object({
  noteId: z.string().uuid().optional(),
  filename: z.string().trim().min(1).max(160),
  mimeType: z.enum(ALLOWED_IMAGE_MIMES),
  dataBase64: z.string().min(16).max(3_200_000), // ~2.2 MB raw max
});

export const importBackupSchema = z.object({
  pages: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().trim().min(1).max(60),
        icon: z.enum(PAGE_ICONS).optional().default('file-text'),
        color: z.enum(PAGE_COLORS).optional().default('sage'),
      })
    )
    .max(200)
    .optional()
    .default([]),
  notes: z
    .array(
      z.object({
        pageId: z.string().optional(),
        title: z.string().max(200).optional().default(''),
        content: z.string().max(500000).optional().default(''),
        isPinned: z.boolean().optional().default(false),
        tags: z.array(z.string().max(32)).max(30).optional().default([]),
      })
    )
    .max(2000)
    .optional()
    .default([]),
  targetPageId: z.string().uuid().optional(),
});

export function isValidUuid(value) {
  return z.string().uuid().safeParse(value).success;
}

export function formatZodError(error) {
  const first = error.issues?.[0];
  return first?.message || 'Invalid request data.';
}
