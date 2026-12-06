import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

const envApiBaseUrl = (import.meta as unknown as { env?: Record<string, string> }).env
  ?.VITE_API_BASE_URL;

export const API_BASE_URL = envApiBaseUrl || "/api";

export type PortalScope = "crm" | "cabinet";

let activePortal: PortalScope = "cabinet";
let activeStorageKey = "lang_school_cabinet_tokens";

/**
 * Настраивает активный портал и ключ хранения токенов в `localStorage` для HTTP-клиента.
 * @param config Параметры портала и опциональный ключ хранилища токенов.
 */
export function configureAuthClient(config: { portal: PortalScope; storageKey?: string }): void {
  activePortal = config.portal;
  activeStorageKey = config.storageKey ?? `lang_school_${config.portal}_tokens`;
}

/** Возвращает активный идентификатор портала (`crm` или `cabinet`). */
export function getActivePortal(): PortalScope {
  return activePortal;
}

export interface StoredTokens {
  access: string;
  refresh: string;
  sid: string;
  portal?: PortalScope;
  expires_in?: number;
}

export const tokenStorage = {
  get(): StoredTokens | null {
    try {
      const raw = window.localStorage.getItem(activeStorageKey);
      if (!raw) return null;
      return JSON.parse(raw) as StoredTokens;
    } catch {
      return null;
    }
  },
  set(tokens: StoredTokens): void {
    window.localStorage.setItem(activeStorageKey, JSON.stringify(tokens));
  },
  clear(): void {
    window.localStorage.removeItem(activeStorageKey);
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
  config.headers["X-Portal"] = activePortal;
  const tokens = tokenStorage.get();
  if (tokens?.access && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${tokens.access}`;
  }
  return config;
});

let refreshPromise: Promise<StoredTokens | null> | null = null;

/** Обновляет пару JWT-токенов через refresh-токен и сохраняет их в локальном хранилище. */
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
      {
        headers: {
          "Content-Type": "application/json",
          "X-Portal": activePortal,
        },
      },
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
