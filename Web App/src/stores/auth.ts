import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { apiClient, extractApiError, TOKEN_STORAGE_KEYS } from '@/api/client';
import type { AuthenticatedUser, LoginResponse } from '@/types/domain';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthenticatedUser | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const initialized = ref(false);

  const isAuthenticated = computed(() => Boolean(user.value));
  const isAdmin = computed(() =>
    Boolean(
      user.value?.roles.some((r) => r === 'super_admin' || r === 'admin'),
    ),
  );
  const isSuperAdmin = computed(() =>
    Boolean(user.value?.roles.includes('super_admin')),
  );

  async function login(email: string, password: string): Promise<boolean> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await apiClient.post<LoginResponse>('/auth/login', {
        email,
        password,
      });

      const hasAdminRole = data.user.roles.some(
        (r) => r === 'super_admin' || r === 'admin',
      );
      if (!hasAdminRole) {
        error.value = 'Administrator privileges are required to access this panel.';
        return false;
      }

      localStorage.setItem(TOKEN_STORAGE_KEYS.accessToken, data.accessToken);
      localStorage.setItem(TOKEN_STORAGE_KEYS.refreshToken, data.refreshToken);
      user.value = data.user;
      initialized.value = true;
      return true;
    } catch (err) {
      error.value = extractApiError(err);
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function fetchCurrentUser(): Promise<boolean> {
    const token = localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken);
    if (!token) {
      initialized.value = true;
      return false;
    }

    try {
      const { data } = await apiClient.get<{ user: AuthenticatedUser }>('/auth/me');
      user.value = data.user;
      initialized.value = true;
      return true;
    } catch {
      user.value = null;
      localStorage.removeItem(TOKEN_STORAGE_KEYS.accessToken);
      localStorage.removeItem(TOKEN_STORAGE_KEYS.refreshToken);
      initialized.value = true;
      return false;
    }
  }

  async function logout(): Promise<void> {
    const refreshToken = localStorage.getItem(TOKEN_STORAGE_KEYS.refreshToken);
    try {
      await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch {
      // Ignore logout network error; clear local session regardless
    } finally {
      localStorage.removeItem(TOKEN_STORAGE_KEYS.accessToken);
      localStorage.removeItem(TOKEN_STORAGE_KEYS.refreshToken);
      user.value = null;
    }
  }

  return {
    user,
    loading,
    error,
    initialized,
    isAuthenticated,
    isAdmin,
    isSuperAdmin,
    login,
    fetchCurrentUser,
    logout,
  };
});
