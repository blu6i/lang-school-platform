import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";

import { getCurrentUser } from "../../entities/user/api";
import type { UserRole } from "../../entities/user/types";
import {
  apiClient,
  getActivePortal,
  tokenStorage,
  type StoredTokens,
} from "../../shared/api/axios";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RestoreAccountPayload {
  email: string;
  password: string;
}

/**
 * Хук управления сессией авторизации текущего портала: профиль, вход, выход и проверка ролей.
 * @returns Состояние текущего пользователя, флаги загрузки и методы авторизации.
 */
export function useAuth() {
  const queryClient = useQueryClient();
  const portal = getActivePortal();

  const userQuery = useQuery({
    queryKey: ["auth", "me", portal],
    queryFn: async () => {
      if (!tokenStorage.get()?.access) {
        return null;
      }
      try {
        return await getCurrentUser();
      } catch (error) {
        if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
          tokenStorage.clear();
          return null;
        }
        throw error;
      }
    },
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      const response = await apiClient.post<StoredTokens>("/auth/login", {
        ...credentials,
        portal,
      });
      tokenStorage.set(response.data);
      try {
        const user = await getCurrentUser();
        return { user, tokens: response.data };
      } catch (error) {
        tokenStorage.clear();
        throw error;
      }
    },
    onSuccess: ({ user }) => {
      queryClient.setQueryData(["auth", "me", portal], user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      const tokens = tokenStorage.get();
      try {
        if (tokens?.access) {
          await apiClient.post("/auth/logout", { refresh: tokens.refresh });
        }
      } finally {
        tokenStorage.clear();
      }
    },
    onSettled: () => {
      queryClient.setQueryData(["auth", "me", portal], null);
      queryClient.clear();
    },
  });

  const hasRole = (roles: UserRole | UserRole[]) => {
    const role = userQuery.data?.role;
    if (!role) return false;
    return Array.isArray(roles) ? roles.includes(role) : role === roles;
  };

  return {
    user: userQuery.data ?? null,
    isLoading: userQuery.isLoading,
    isError: userQuery.isError,
    retryAuth: userQuery.refetch,
    hasStoredSession: Boolean(tokenStorage.get()?.access),
    isAuthenticated: Boolean(userQuery.data),
    login: loginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    hasRole,
  };
}
