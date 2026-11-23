import { apiClient } from "../../shared/api/axios";
import type { ClientProfile } from "../user/types";
import type {
  Application,
  ApplicationCreateClientPayload,
  ApplicationCreatePayload,
  ApplicationEnrollPayload,
  ApplicationNotePayload,
  ApplicationStatusTransitionPayload,
  ApplicationUpdatePayload,
  GroupApplication,
  GroupApplicationDetail,
  NotificationsResponse,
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

export async function createClientFromApplication(
  id: number,
  payload: ApplicationCreateClientPayload,
): Promise<{ application: GroupApplicationDetail; client: ClientProfile }> {
  const { data } = await apiClient.post<{
    application: GroupApplicationDetail;
    client: ClientProfile;
  }>(`/admissions/applications/${id}/create-client/`, payload);
  return data;
}

export async function enrollApplication(
  id: number,
  payload: ApplicationEnrollPayload,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<GroupApplicationDetail>(
    `/admissions/applications/${id}/enroll/`,
    payload,
  );
  return data;
}

export async function duplicateApplication(
  id: number,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<GroupApplicationDetail>(
    `/admissions/applications/${id}/duplicate/`,
    {},
  );
  return data;
}

export async function addApplicationNote(
  id: number,
  payload: ApplicationNotePayload,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<GroupApplicationDetail>(
    `/admissions/applications/${id}/notes/`,
    payload,
  );
  return data;
}

export async function getNotifications(): Promise<NotificationsResponse> {
  const { data } = await apiClient.get<NotificationsResponse>(
    "/admissions/notifications/",
  );
  return data;
}

export async function markApplicationViewed(
  id: number,
): Promise<{ application_id: number; is_read: boolean }> {
  const { data } = await apiClient.post<{
    application_id: number;
    is_read: boolean;
  }>(`/admissions/applications/${id}/mark-viewed/`, {});
  return data;
}

export async function markAllNotificationsRead(): Promise<{
  marked_count: number;
  unread_count: number;
}> {
  const { data } = await apiClient.post<{
    marked_count: number;
    unread_count: number;
  }>("/admissions/notifications/read-all/", {});
  return data;
}
