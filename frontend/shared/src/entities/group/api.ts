import { apiClient } from "../../shared/api/axios";
import type { Group } from "./types";

export async function getGroups(): Promise<Group[]> {
  const { data } = await apiClient.get<Group[]>("/education/groups/");
  return data;
}

export async function getGroupById(id: number): Promise<Group> {
  const { data } = await apiClient.get<Group>(`/education/groups/${id}/`);
  return data;
}
