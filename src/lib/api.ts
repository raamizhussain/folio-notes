import type { Note, NoteSort, Page, PageColor, PageIcon, User } from '../types';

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

export const api = {
  auth: {
    me: () => request<{ user: User | null }>('/api/auth/me'),
    register: (payload: { name: string; email: string; password: string }) =>
      request<{ user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    login: (payload: { email: string; password: string }) =>
      request<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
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
    remove: (id: string, moveToPageId?: string) => {
      const query = moveToPageId
        ? `?moveTo=${encodeURIComponent(moveToPageId)}`
        : '';
      return request<{ ok: boolean; deletedId: string }>(
        `/api/pages/${encodeURIComponent(id)}${query}`,
        { method: 'DELETE' }
      );
    },
  },

  notes: {
    list: (params?: {
      pageId?: string;
      pinned?: boolean;
      q?: string;
      sort?: NoteSort;
    }) => {
      const sp = new URLSearchParams();
      if (params?.pageId) sp.set('pageId', params.pageId);
      if (params?.pinned) sp.set('pinned', 'true');
      if (params?.q?.trim()) sp.set('q', params.q.trim());
      if (params?.sort) sp.set('sort', params.sort);
      const qs = sp.toString();
      return request<{ notes: Note[] }>(`/api/notes${qs ? `?${qs}` : ''}`);
    },
    create: (payload: {
      pageId: string;
      title?: string;
      content?: string;
      isPinned?: boolean;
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
      }>,
      options?: { keepalive?: boolean }
    ) =>
      request<{ note: Note }>(`/api/notes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
        keepalive: options?.keepalive,
      }),
    remove: (id: string) =>
      request<{ ok: boolean; deletedId: string }>(
        `/api/notes/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
  },
};
