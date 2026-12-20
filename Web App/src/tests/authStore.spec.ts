import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from '@/stores/auth';
import { apiClient, TOKEN_STORAGE_KEYS } from '@/api/client';

vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
  return {
    ...actual,
    apiClient: {
      post: vi.fn(),
      get: vi.fn(),
    },
  };
});

describe('useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('logs in an admin user and persists JWT tokens', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: {
        accessToken: 'access-123',
        refreshToken: 'refresh-456',
        user: {
          id: 'u1',
          email: 'admin@massit.local',
          fullName: 'Super Admin',
          roles: ['super_admin'],
          status: 'active',
        },
      },
    });

    const store = useAuthStore();
    const ok = await store.login('admin@massit.local', 'password123');

    expect(ok).toBe(true);
    expect(store.isAuthenticated).toBe(true);
    expect(store.isSuperAdmin).toBe(true);
    expect(localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken)).toBe('access-123');
    expect(localStorage.getItem(TOKEN_STORAGE_KEYS.refreshToken)).toBe('refresh-456');
  });

  it('rejects non-admin users from logging into the admin panel', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: {
        accessToken: 'access-123',
        refreshToken: 'refresh-456',
        user: {
          id: 'u2',
          email: 'user@massit.local',
          fullName: 'Regular User',
          roles: ['individual_user'],
          status: 'active',
        },
      },
    });

    const store = useAuthStore();
    const ok = await store.login('user@massit.local', 'password123');

    expect(ok).toBe(false);
    expect(store.isAuthenticated).toBe(false);
    expect(store.error).toContain('Administrator privileges');
  });

  it('clears tokens and user state on logout', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEYS.accessToken, 'access-123');
    localStorage.setItem(TOKEN_STORAGE_KEYS.refreshToken, 'refresh-456');
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });

    const store = useAuthStore();
    await store.logout();

    expect(store.user).toBeNull();
    expect(localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken)).toBeNull();
    expect(localStorage.getItem(TOKEN_STORAGE_KEYS.refreshToken)).toBeNull();
  });
});
