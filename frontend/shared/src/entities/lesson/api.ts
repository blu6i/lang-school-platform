import { apiClient } from "../../shared/api/axios";
import type { GradebookEntry, Lesson } from "./types";

export async function getLessons(groupId?: number): Promise<Lesson[]> {
  const { data } = await apiClient.get<Lesson[]>("/education/lessons/", {
    params: groupId ? { group: groupId } : undefined,
  });
  return data;
}

export async function getGradebookEntries(lessonId?: number): Promise<GradebookEntry[]> {
  const { data } = await apiClient.get<GradebookEntry[]>("/education/gradebook/", {
    params: lessonId ? { lesson: lessonId } : undefined,
  });
  return data;
}
