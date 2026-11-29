import { apiClient } from "../../shared/api/axios";
import type { StudyGroupListResponse } from "../group/types";
import type {
  StudyPlanCopyPayload,
  StudyPlanCreatePayload,
  StudyPlanDetail,
  StudyPlanGroupsParams,
  StudyPlanListParams,
  StudyPlanListResponse,
} from "./types";

export async function getStudyPlans(
  params?: StudyPlanListParams,
): Promise<StudyPlanListResponse> {
  const { data } = await apiClient.get<StudyPlanListResponse>(
    "/education/study-plans/",
    { params },
  );
  return data;
}

export async function getStudyPlanById(id: number): Promise<StudyPlanDetail> {
  const { data } = await apiClient.get<StudyPlanDetail>(
    `/education/study-plans/${id}/`,
  );
  return data;
}

export async function createStudyPlan(
  payload: StudyPlanCreatePayload,
): Promise<StudyPlanDetail> {
  const { data } = await apiClient.post<StudyPlanDetail>(
    "/education/study-plans/",
    payload,
  );
  return data;
}

export async function archiveStudyPlan(id: number): Promise<StudyPlanDetail> {
  const { data } = await apiClient.post<StudyPlanDetail>(
    `/education/study-plans/${id}/archive/`,
  );
  return data;
}

export async function copyStudyPlan(
  id: number,
  payload: StudyPlanCopyPayload,
): Promise<StudyPlanDetail> {
  const { data } = await apiClient.post<StudyPlanDetail>(
    `/education/study-plans/${id}/copy/`,
    payload,
  );
  return data;
}

export async function getStudyPlanGroups(
  id: number,
  params?: StudyPlanGroupsParams,
): Promise<StudyGroupListResponse> {
  const { data } = await apiClient.get<StudyGroupListResponse>(
    `/education/study-plans/${id}/groups/`,
    { params },
  );
  return data;
}
