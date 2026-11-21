import { apiClient } from "../../shared/api/axios";
import type { Application, ApplicationCreatePayload } from "./types";

export async function getApplications(): Promise<Application[]> {
  const { data } = await apiClient.get<Application[]>("/admissions/applications/");
  return data;
}

export async function createApplication(payload: ApplicationCreatePayload): Promise<Application> {
  const { data } = await apiClient.post<Application>("/admissions/applications/", payload);
  return data;
}
