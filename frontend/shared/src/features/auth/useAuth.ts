import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getCurrentUser } from "../../entities/user/api";
import type { UserRole } from "../../entities/user/types";
import { apiClient } from "../../shared/api/axios";

export interface LoginCredentials {
  username: string;
  password: string;
}

export function useAuth() {
  const queryClient = useQueryClient();

  const userQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: getCurrentUser,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      await apiClient.post("/auth/login/", credentials);
      return getCurrentUser();
    },
    onSuccess: (user) => {
      queryClient.setQueryData(["auth", "me"], user);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post("/auth/logout/");
    },
    onSuccess: () => {
      queryClient.setQueryData(["auth", "me"], null);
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
    isAuthenticated: Boolean(userQuery.data),
    login: loginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    hasRole,
  };
}
