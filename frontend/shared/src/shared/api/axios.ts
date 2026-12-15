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
    return null;
  },
  set(_tokens: StoredTokens): void {
    // Токены хранятся в HttpOnly-cookie на бэкенде; очищаем устаревший ключ в localStorage.
    try {
      window.localStorage.removeItem(activeStorageKey);
    } catch {
      // Игнорируем недоступность localStorage.
    }
  },
  clear(): void {
    try {
      window.localStorage.removeItem(activeStorageKey);
    } catch {
      // Игнорируем недоступность localStorage.
    }
  },
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  config.headers["X-Portal"] = activePortal;
  return config;
});

let refreshPromise: Promise<boolean> | null = null;

/** Обновляет пару JWT-токенов через HttpOnly refresh-cookie. */
async function refreshAccessToken(): Promise<boolean> {
  try {
    await axios.post(
      `${API_BASE_URL}/auth/refresh`,
      {},
      {
        withCredentials: true,
        headers: {
          "Content-Type": "application/json",
          "X-Portal": activePortal,
        },
      },
    );
    return true;
  } catch {
    return false;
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
      !originalRequest.url?.includes("/auth/refresh") &&
      !originalRequest.url?.includes("/auth/logout")
    ) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const refreshed = await refreshPromise;
      if (refreshed) {
        return apiClient(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);
