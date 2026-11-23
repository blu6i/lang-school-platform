import { apiClient } from "../../shared/api/axios";
import type {
  Group,
  StudyGroupListParams,
  StudyGroupListResponse,
} from "./types";

export async function getGroups(): Promise<Group[]> {
  const { data } = await apiClient.get<Group[]>("/education/groups/");
  return data;
}

export async function getStudyGroups(
  params?: StudyGroupListParams,
): Promise<StudyGroupListResponse> {
  const { data } = await apiClient.get<StudyGroupListResponse>(
    "/education/groups/",
    { params },
  );
  return data;
}

export async function getGroupById(id: number): Promise<Group> {
  const { data } = await apiClient.get<Group>(`/education/groups/${id}/`);
  return data;
}
