import type {
  Note,
  NoteSort,
  NoteVersion,
  Page,
  PageColor,
  PageIcon,
  SessionInfo,
  Tag,
  TrashedNote,
  TrashedPage,
  User,
} from '../types';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'same-origin',
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export interface AuthMeResponse {
  user: User | null;
  sessionId?: string;
  vaultUnlocked?: boolean;
  vaultUnlockedUntil?: string | null;
  emailConfigured?: boolean;
}

export const api = {
  auth: {
    me: () => request<AuthMeResponse>('/api/auth/me'),
    register: (payload: { name: string; email: string; password: string }) =>
      request<AuthMeResponse & { user: User; verificationSent?: boolean }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    login: (payload: { email: string; password: string }) =>
      request<AuthMeResponse & { user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
    sendVerification: () =>
      request<{ ok: boolean; delivered?: boolean; emailConfigured?: boolean; alreadyVerified?: boolean }>(
        '/api/auth/send-verification',
        { method: 'POST' }
      ),
    verifyEmail: (token: string) =>
      request<{ ok: boolean }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      }),
    forgotPassword: (email: string) =>
      request<{ ok: boolean; message: string; emailConfigured?: boolean }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        }
      ),
    resetPassword: (token: string, newPassword: string) =>
      request<{ ok: boolean }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      }),
    updateProfile: (name: string) =>
      request<{ user: User }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ ok: boolean }>('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    listSessions: () =>
      request<{ sessions: SessionInfo[] }>('/api/auth/sessions'),
    revokeSession: (id: string) =>
      request<{ ok: boolean; revokedCurrent: boolean }>(
        `/api/auth/sessions/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
    revokeOtherSessions: () =>
      request<{ ok: boolean }>('/api/auth/sessions/revoke-others', {
        method: 'POST',
      }),
    vaultSetup: (passkey: string, currentPasskey?: string) =>
      request<{ ok: boolean; hasPasskey: boolean; unlocked: boolean; unlockedUntil: string }>(
        '/api/auth/vault/setup',
        {
          method: 'POST',
          body: JSON.stringify({ passkey, currentPasskey }),
        }
      ),
    vaultUnlock: (passkey: string) =>
      request<{ ok: boolean; unlocked: boolean; unlockedUntil: string }>(
        '/api/auth/vault/unlock',
        {
          method: 'POST',
          body: JSON.stringify({ passkey }),
        }
      ),
    vaultLock: () =>
      request<{ ok: boolean; unlocked: boolean }>('/api/auth/vault/lock', {
        method: 'POST',
      }),
    deleteAccount: (password: string) =>
      request<{ ok: boolean }>('/api/auth/me', {
        method: 'DELETE',
        body: JSON.stringify({ password }),
      }),
  },

  pages: {
    list: () => request<{ pages: Page[] }>('/api/pages'),
    create: (payload: { title: string; icon: PageIcon; color: PageColor }) =>
      request<{ page: Page }>('/api/pages', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: Partial<{ title: string; icon: PageIcon; color: PageColor; sortOrder: number }>
    ) =>
      request<{ page: Page }>(`/api/pages/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    reorder: (orderedIds: string[]) =>
      request<{ ok: boolean }>('/api/pages/reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds }),
      }),
    remove: (id: string, moveToPageId?: string) => {
      const query = moveToPageId
        ? `?moveTo=${encodeURIComponent(moveToPageId)}`
        : '';
      return request<{ ok: boolean; deletedId: string; trashed?: boolean }>(
        `/api/pages/${encodeURIComponent(id)}${query}`,
        { method: 'DELETE' }
      );
    },
  },

  notes: {
    list: (params?: {
      pageId?: string;
      tagId?: string;
      pinned?: boolean;
      hidden?: boolean;
      q?: string;
      sort?: NoteSort;
    }) => {
      const sp = new URLSearchParams();
      if (params?.pageId) sp.set('pageId', params.pageId);
      if (params?.tagId) sp.set('tagId', params.tagId);
      if (params?.pinned) sp.set('pinned', 'true');
      if (params?.hidden) sp.set('hidden', 'true');
      if (params?.q?.trim()) sp.set('q', params.q.trim());
      if (params?.sort) sp.set('sort', params.sort);
      const qs = sp.toString();
      return request<{ notes: Note[] }>(`/api/notes${qs ? `?${qs}` : ''}`);
    },
    get: (id: string) =>
      request<{ note: Note }>(`/api/notes/${encodeURIComponent(id)}`),
    create: (payload: {
      pageId: string;
      title?: string;
      content?: string;
      isPinned?: boolean;
      isHidden?: boolean;
      tagIds?: string[];
    }) =>
      request<{ note: Note }>('/api/notes', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: Partial<{
        pageId: string;
        title: string;
        content: string;
        isPinned: boolean;
        isHidden: boolean;
        tagIds: string[];
      }>,
      options?: { keepalive?: boolean }
    ) =>
      request<{ note: Note }>(`/api/notes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
        keepalive: options?.keepalive,
      }),
    remove: (id: string) =>
      request<{ ok: boolean; deletedId: string; trashed?: boolean }>(
        `/api/notes/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
    setLock: (id: string, password: string, currentPassword?: string) =>
      request<{ ok: boolean; hasPassword: boolean; isLocked: boolean }>(
        `/api/notes/${encodeURIComponent(id)}/lock`,
        {
          method: 'POST',
          body: JSON.stringify({ password, currentPassword }),
        }
      ),
    removeLock: (id: string, password: string) =>
      request<{ ok: boolean; hasPassword: boolean; isLocked: boolean }>(
        `/api/notes/${encodeURIComponent(id)}/lock`,
        {
          method: 'DELETE',
          body: JSON.stringify({ password }),
        }
      ),
    unlock: (id: string, password: string) =>
      request<{ note: Note }>(
        `/api/notes/${encodeURIComponent(id)}/unlock`,
        {
          method: 'POST',
          body: JSON.stringify({ password }),
        }
      ),
    lockNow: (id: string) =>
      request<{ ok: boolean }>(
        `/api/notes/${encodeURIComponent(id)}/lock-now`,
        { method: 'POST' }
      ),
    listVersions: (id: string) =>
      request<{ versions: NoteVersion[] }>(
        `/api/notes/${encodeURIComponent(id)}/versions`
      ),
    createVersion: (id: string) =>
      request<{ ok: boolean }>(
        `/api/notes/${encodeURIComponent(id)}/versions`,
        { method: 'POST' }
      ),
    restoreVersion: (id: string, versionId: string) =>
      request<{ note: Note }>(
        `/api/notes/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}/restore`,
        { method: 'POST' }
      ),
  },

  tags: {
    list: () => request<{ tags: Tag[] }>('/api/tags'),
    create: (payload: { name: string; color?: PageColor }) =>
      request<{ tag: Tag }>('/api/tags', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: Partial<{ name: string; color: PageColor }>) =>
      request<{ tag: Tag }>(`/api/tags/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    remove: (id: string) =>
      request<{ ok: boolean; deletedId: string }>(
        `/api/tags/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
  },

  trash: {
    list: () =>
      request<{ pages: TrashedPage[]; notes: TrashedNote[] }>('/api/trash'),
    restorePage: (id: string) =>
      request<{ ok: boolean }>(
        `/api/trash/pages/${encodeURIComponent(id)}/restore`,
        { method: 'POST' }
      ),
    restoreNote: (id: string) =>
      request<{ ok: boolean }>(
        `/api/trash/notes/${encodeURIComponent(id)}/restore`,
        { method: 'POST' }
      ),
    deletePage: (id: string) =>
      request<{ ok: boolean }>(`/api/trash/pages/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    deleteNote: (id: string) =>
      request<{ ok: boolean }>(`/api/trash/notes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    empty: () =>
      request<{ ok: boolean }>('/api/trash/empty', { method: 'DELETE' }),
  },

  attachments: {
    upload: (payload: {
      noteId?: string;
      filename: string;
      mimeType: string;
      dataBase64: string;
    }) =>
      request<{
        attachment: {
          id: string;
          filename: string;
          mimeType: string;
          sizeBytes: number;
          url: string;
        };
      }>('/api/attachments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },

  importBackup: (payload: {
    pages?: Array<{ id?: string; title: string; icon?: PageIcon; color?: PageColor }>;
    notes?: Array<{
      pageId?: string;
      title?: string;
      content?: string;
      isPinned?: boolean;
      tags?: string[];
    }>;
    targetPageId?: string;
  }) =>
    request<{ ok: boolean; importedPages: number; importedNotes: number }>(
      '/api/import',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
