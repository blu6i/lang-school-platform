import { z } from "zod";

import { apiClient } from "../../shared/api/axios";
import { parseApiResponse } from "../../shared/api/validate";
import {
  ApplicationCreateClientResponseSchema,
  ApplicationEnrollResponseSchema,
  GroupApplicationAuditSchema,
  GroupApplicationDetailSchema,
  GroupApplicationSchema,
  RelatedApplicationBriefSchema,
} from "./schemas";
import type {
  Application,
  ApplicationCreateClientPayload,
  ApplicationCreateClientResponse,
  ApplicationCreatePayload,
  ApplicationEnrollPayload,
  ApplicationEnrollResponse,
  ApplicationNotePayload,
  ApplicationStatusTransitionPayload,
  ApplicationUpdatePayload,
  GroupApplication,
  GroupApplicationAudit,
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
  const { data } = await apiClient.post<unknown>(
    "/admissions/applications/public/",
    payload,
  );
  return parseApiResponse(
    GroupApplicationSchema,
    data,
    "POST /admissions/applications/public/",
  );
}

export async function getApplicationsList(params?: {
  phone?: string;
  email?: string;
  contact?: string;
  status?: string;
  submission_channel?: string;
}): Promise<GroupApplication[]> {
  const { data } = await apiClient.get<unknown>(
    "/admissions/applications/",
    { params },
  );
  return parseApiResponse(
    z.array(GroupApplicationSchema),
    data,
    "GET /admissions/applications/",
  );
}

export async function getApplicationById(
  id: number,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.get<unknown>(
    `/admissions/applications/${id}/`,
  );
  return parseApiResponse(
    GroupApplicationDetailSchema,
    data,
    `GET /admissions/applications/${id}/`,
  );
}

export async function updateApplication(
  id: number,
  payload: ApplicationUpdatePayload,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.patch<unknown>(
    `/admissions/applications/${id}/`,
    payload,
  );
  return parseApiResponse(
    GroupApplicationDetailSchema,
    data,
    `PATCH /admissions/applications/${id}/`,
  );
}

export async function getRelatedApplications(
  id: number,
): Promise<RelatedApplicationBrief[]> {
  const { data } = await apiClient.get<unknown>(
    `/admissions/applications/${id}/related/`,
  );
  return parseApiResponse(
    z.array(RelatedApplicationBriefSchema),
    data,
    `GET /admissions/applications/${id}/related/`,
  );
}

export async function transitionApplicationStatus(
  id: number,
  payload: ApplicationStatusTransitionPayload,
): Promise<GroupApplication> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/status/`,
    payload,
  );
  return parseApiResponse(
    GroupApplicationSchema,
    data,
    `POST /admissions/applications/${id}/status/`,
  );
}

export async function createClientFromApplication(
  id: number,
  payload: ApplicationCreateClientPayload,
): Promise<ApplicationCreateClientResponse> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/create-client/`,
    payload,
  );
  return parseApiResponse(
    ApplicationCreateClientResponseSchema,
    data,
    `POST /admissions/applications/${id}/create-client/`,
  );
}

export async function enrollApplication(
  id: number,
  payload: ApplicationEnrollPayload,
): Promise<ApplicationEnrollResponse> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/enroll/`,
    payload,
  );
  return parseApiResponse(
    ApplicationEnrollResponseSchema,
    data,
    `POST /admissions/applications/${id}/enroll/`,
  );
}

export async function duplicateApplication(
  id: number,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/duplicate/`,
    {},
  );
  return parseApiResponse(
    GroupApplicationDetailSchema,
    data,
    `POST /admissions/applications/${id}/duplicate/`,
  );
}

export async function addApplicationNote(
  id: number,
  payload: ApplicationNotePayload,
): Promise<GroupApplicationAudit> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/notes/`,
    payload,
  );
  return parseApiResponse(
    GroupApplicationAuditSchema,
    data,
    `POST /admissions/applications/${id}/notes/`,
  );
}

export async function takeApplicationInWork(
  id: number,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/take/`,
    {},
  );
  return parseApiResponse(
    GroupApplicationDetailSchema,
    data,
    `POST /admissions/applications/${id}/take/`,
  );
}

export async function releaseApplicationLock(
  id: number,
): Promise<GroupApplicationDetail> {
  const { data } = await apiClient.post<unknown>(
    `/admissions/applications/${id}/release/`,
    {},
  );
  return parseApiResponse(
    GroupApplicationDetailSchema,
    data,
    `POST /admissions/applications/${id}/release/`,
  );
}
