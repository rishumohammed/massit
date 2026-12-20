import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? '';

export const TOKEN_STORAGE_KEYS = {
  accessToken: 'massit_portal_access_token',
  refreshToken: 'massit_portal_refresh_token',
} as const;

export const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api/v1`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise: Promise<string | null> | null = null;

export async function performTokenRefresh(): Promise<string | null> {
  const refreshToken = localStorage.getItem(TOKEN_STORAGE_KEYS.refreshToken);
  if (!refreshToken) return null;

  try {
    const res = await axios.post<{
      accessToken: string;
      refreshToken: string;
    }>(`${API_BASE_URL}/api/v1/auth/refresh`, { refreshToken });

    localStorage.setItem(TOKEN_STORAGE_KEYS.accessToken, res.data.accessToken);
    localStorage.setItem(TOKEN_STORAGE_KEYS.refreshToken, res.data.refreshToken);
    return res.data.accessToken;
  } catch {
    localStorage.removeItem(TOKEN_STORAGE_KEYS.accessToken);
    localStorage.removeItem(TOKEN_STORAGE_KEYS.refreshToken);
    return null;
  }
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = performTokenRefresh().finally(() => {
          refreshPromise = null;
        });
      }
      const newToken = await refreshPromise;
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);

export function extractApiError(err: unknown): { status?: number; message: string } {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: { message?: string }; message?: string }
      | undefined;
    return {
      status: err.response?.status,
      message:
        data?.error?.message ||
        data?.message ||
        err.message ||
        'Request failed',
    };
  }
  if (err instanceof Error) return { message: err.message };
  return { message: 'An unexpected error occurred' };
}
