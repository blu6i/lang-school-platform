import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

const envApiBaseUrl = (import.meta as unknown as { env?: Record<string, string> }).env
  ?.VITE_API_BASE_URL;

export const API_BASE_URL = envApiBaseUrl || "/api";

const TOKEN_STORAGE_KEY = "lang_school_auth_tokens";

export interface StoredTokens {
  access: string;
  refresh: string;
  sid: string;
  expires_in?: number;
}

export const tokenStorage = {
  get(): StoredTokens | null {
    try {
      const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as StoredTokens;
    } catch {
      return null;
    }
  },
  set(tokens: StoredTokens): void {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  },
  clear(): void {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  },
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: false,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const tokens = tokenStorage.get();
  if (tokens?.access && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${tokens.access}`;
  }
  return config;
});

let refreshPromise: Promise<StoredTokens | null> | null = null;

async function refreshAccessToken(): Promise<StoredTokens | null> {
  const current = tokenStorage.get();
  if (!current?.refresh) {
    tokenStorage.clear();
    return null;
  }

  try {
    const response = await axios.post<StoredTokens>(
      `${API_BASE_URL}/auth/refresh`,
      { refresh: current.refresh },
      { headers: { "Content-Type": "application/json" } },
    );
    tokenStorage.set(response.data);
    return response.data;
  } catch {
    tokenStorage.clear();
    return null;
  }
}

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
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/refresh")
    ) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const nextTokens = await refreshPromise;
      if (nextTokens?.access) {
        originalRequest.headers.Authorization = `Bearer ${nextTokens.access}`;
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);
