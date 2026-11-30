import { apiClient } from "../../shared/api/axios";
import type {
  ChangeTeacherStatusPayload,
  CreateTeacherPayload,
  TeacherAvailabilityResponse,
  TeacherDetail,
  TeacherGroupsParams,
  TeacherGroupsResponse,
  TeacherListParams,
  TeacherListResponse,
  TeacherQualification,
  TeacherQualificationInput,
  UpdateTeacherPayload,
} from "./types";

export async function getTeachers(
  params?: TeacherListParams,
): Promise<TeacherListResponse> {
  const { data } = await apiClient.get<TeacherListResponse>(
    "/users/teachers/",
    { params },
  );
  return data;
}

export async function getTeacherById(id: number): Promise<TeacherDetail> {
  const { data } = await apiClient.get<TeacherDetail>(
    `/users/teachers/${id}/`,
  );
  return data;
}

export async function createTeacher(
  payload: CreateTeacherPayload,
): Promise<TeacherDetail> {
  const { data } = await apiClient.post<TeacherDetail>(
    "/users/teachers/",
    payload,
  );
  return data;
}

export async function updateTeacher(
  id: number,
  payload: UpdateTeacherPayload,
): Promise<TeacherDetail> {
  const { data } = await apiClient.patch<TeacherDetail>(
    `/users/teachers/${id}/`,
    payload,
  );
  return data;
}

export async function changeTeacherStatus(
  id: number,
  payload: ChangeTeacherStatusPayload,
): Promise<TeacherDetail> {
  const { data } = await apiClient.post<TeacherDetail>(
    `/users/teachers/${id}/status/`,
    payload,
  );
  return data;
}

export async function addTeacherQualification(
  teacherId: number,
  payload: TeacherQualificationInput,
): Promise<TeacherQualification> {
  const { data } = await apiClient.post<TeacherQualification>(
    `/users/teachers/${teacherId}/qualifications/`,
    payload,
  );
  return data;
}

export async function updateTeacherQualification(
  teacherId: number,
  qualificationId: number,
  payload: TeacherQualificationInput,
): Promise<TeacherQualification> {
  const { data } = await apiClient.patch<TeacherQualification>(
    `/users/teachers/${teacherId}/qualifications/${qualificationId}/`,
    payload,
  );
  return data;
}

export async function deleteTeacherQualification(
  teacherId: number,
  qualificationId: number,
): Promise<void> {
  await apiClient.delete(
    `/users/teachers/${teacherId}/qualifications/${qualificationId}/`,
  );
}

export async function getTeacherAvailability(
  teacherId: number,
  params?: { date_from?: string; date_to?: string },
): Promise<TeacherAvailabilityResponse> {
  const { data } = await apiClient.get<TeacherAvailabilityResponse>(
    `/users/teachers/${teacherId}/availability/`,
    { params },
  );
  return data;
}

export async function getTeacherGroups(
  teacherId: number,
  params?: TeacherGroupsParams,
): Promise<TeacherGroupsResponse> {
  const { data } = await apiClient.get<TeacherGroupsResponse>(
    `/users/teachers/${teacherId}/groups/`,
    { params },
  );
  return data;
}
