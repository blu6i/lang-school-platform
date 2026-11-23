import { apiClient } from "../../shared/api/axios";
import type {
  Application,
  ApplicationCreatePayload,
  ApplicationStatusTransitionPayload,
  ApplicationUpdatePayload,
  GroupApplication,
  GroupApplicationDetail,
  PublicApplicationCreatePayload,
  RelatedApplicationBrief,
} from "./types";

export async function getApplications(): Promise<Application[]> {
  const { data } = await apiClient.get<Application[]>("/admissions/applications/");
  return data;
}

export async function createApplication(
  payload: ApplicationCreatePayload,
): Promise<Application> {
  const { data } = await apiClient.post<Application>(
    "/admissions/applications/",
    payload,
  );
  return data;
}

export async function createPublicApplication(
  payload: PublicApplicationCreatePayload,
): Promise<GroupApplication> {
  const { data } = await apiClient.post<GroupApplication>(
    "/admissions/applications/public/",
    payload,
  );
  return data;
}

export async function getApplicationsList(params?: {
  phone?: string;
  email?: string;
  contact?: string;
  status?: string;
  submission_channel?: string;
}): Promise<GroupApplication[]> {
  const { data } = await apiClient.get<GroupApplication[]>(
    "/admissions/applications/",
    { params },
  );
  return data;
}

export async function getApplicationById(
  id: number,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.get<GroupApplicationDetail>(
    `/admissions/applications/${id}/`,
  );
  return data;
}

export async function updateApplication(
  id: number,
  payload: ApplicationUpdatePayload,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.patch<GroupApplicationDetail>(
    `/admissions/applications/${id}/`,
    payload,
  );
  return data;
}

export async function getRelatedApplications(
  id: number,
): Promise<RelatedApplicationBrief[]> {
  const { data } = await apiClient.get<RelatedApplicationBrief[]>(
    `/admissions/applications/${id}/related/`,
  );
  return data;
}

export async function transitionApplicationStatus(
  id: number,
  payload: ApplicationStatusTransitionPayload,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<GroupApplicationDetail>(
    `/admissions/applications/${id}/status/`,
    payload,
  );
  return data;
}
