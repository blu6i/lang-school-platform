import { apiClient } from "../../shared/api/axios";
import type { User } from "./types";

export async function getCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>("/users/me/");
  return data;
}
