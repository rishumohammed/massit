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

describe('Portal useAuthStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('allows individual_user to log in and stores JWT tokens', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: {
        accessToken: 'acc-1',
        refreshToken: 'ref-1',
        user: {
          id: 'u1',
          email: 'user@massit.local',
          fullName: 'Individual User',
          roles: ['individual_user'],
          status: 'active',
        },
      },
    });

    const store = useAuthStore();
    const ok = await store.login('user@massit.local', 'password123');

    expect(ok).toBe(true);
    expect(store.isAuthenticated).toBe(true);
    expect(localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken)).toBe('acc-1');
  });

  it('clears tokens on logout', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEYS.accessToken, 'acc-1');
    localStorage.setItem(TOKEN_STORAGE_KEYS.refreshToken, 'ref-1');
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: {} });

    const store = useAuthStore();
    await store.logout();

    expect(store.user).toBeNull();
    expect(localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken)).toBeNull();
  });
});
