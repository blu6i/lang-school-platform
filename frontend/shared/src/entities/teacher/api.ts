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

/**
 * Возвращает список преподавателей с поиском, фильтрацией и пагинацией.
 *
 * @param params Необязательные параметры фильтрации списка преподавателей.
 */
export async function getTeachers(
  params?: TeacherListParams,
): Promise<TeacherListResponse> {
  const { data } = await apiClient.get<TeacherListResponse>(
    "/users/teachers/",
    { params },
  );
  return data;
}

/**
 * Возвращает подробную карточку преподавателя по его идентификатору.
 *
 * @param id Идентификатор преподавателя.
 */
export async function getTeacherById(id: number): Promise<TeacherDetail> {
  const { data } = await apiClient.get<TeacherDetail>(
    `/users/teachers/${id}/`,
  );
  return data;
}

/**
 * Создаёт профиль нового преподавателя и учётную запись сотрудника.
 *
 * @param payload Данные для создания преподавателя.
 */
export async function createTeacher(
  payload: CreateTeacherPayload,
): Promise<TeacherDetail> {
  const { data } = await apiClient.post<TeacherDetail>(
    "/users/teachers/",
    payload,
  );
  return data;
}

/**
 * Частично обновляет данные карточки преподавателя.
 *
 * @param id Идентификатор преподавателя.
 * @param payload Поля профиля преподавателя для обновления.
 */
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

/**
 * Изменяет рабочий статус преподавателя с фиксацией периода и причины.
 *
 * @param id Идентификатор преподавателя.
 * @param payload Параметры смены статуса преподавателя.
 */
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

/**
 * Добавляет квалификацию (язык, уровень, возрастную категорию) преподавателю.
 *
 * @param teacherId Идентификатор преподавателя.
 * @param payload Данные добавляемой квалификации.
 */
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

/**
 * Обновляет существующую квалификацию преподавателя.
 *
 * @param teacherId Идентификатор преподавателя.
 * @param qualificationId Идентификатор записи квалификации.
 * @param payload Обновляемые данные квалификации.
 */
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

/**
 * Удаляет запись о квалификации преподавателя.
 *
 * @param teacherId Идентификатор преподавателя.
 * @param qualificationId Идентификатор записи квалификации.
 */
export async function deleteTeacherQualification(
  teacherId: number,
  qualificationId: number,
): Promise<void> {
  await apiClient.delete(
    `/users/teachers/${teacherId}/qualifications/${qualificationId}/`,
  );
}

/**
 * Возвращает матрицу доступности и занятости преподавателя за период.
 *
 * @param teacherId Идентификатор преподавателя.
 * @param params Необязательный диапазон дат (`date_from`, `date_to`).
 */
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

/**
 * Возвращает список учебных групп, закреплённых за преподавателем.
 *
 * @param teacherId Идентификатор преподавателя.
 * @param params Необязательные параметры фильтрации групп преподавателя.
 */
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
