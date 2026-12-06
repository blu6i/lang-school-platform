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

/**
 * Возвращает список учебных планов с фильтрацией и пагинацией.
 *
 * @param params Необязательные параметры фильтрации списка учебных планов.
 */
export async function getStudyPlans(
  params?: StudyPlanListParams,
): Promise<StudyPlanListResponse> {
  const { data } = await apiClient.get<StudyPlanListResponse>(
    "/education/study-plans/",
    { params },
  );
  return data;
}

/**
 * Возвращает подробную информацию об учебном плане по его идентификатору.
 *
 * @param id Идентификатор учебного плана.
 */
export async function getStudyPlanById(id: number): Promise<StudyPlanDetail> {
  const { data } = await apiClient.get<StudyPlanDetail>(
    `/education/study-plans/${id}/`,
  );
  return data;
}

/**
 * Создаёт новый учебный план с программой занятий и контрольными точками.
 *
 * @param payload Данные для создания учебного плана.
 */
export async function createStudyPlan(
  payload: StudyPlanCreatePayload,
): Promise<StudyPlanDetail> {
  const { data } = await apiClient.post<StudyPlanDetail>(
    "/education/study-plans/",
    payload,
  );
  return data;
}

/**
 * Переводит учебный план в архивный статус.
 *
 * @param id Идентификатор учебного плана.
 */
export async function archiveStudyPlan(id: number): Promise<StudyPlanDetail> {
  const { data } = await apiClient.post<StudyPlanDetail>(
    `/education/study-plans/${id}/archive/`,
  );
  return data;
}

/**
 * Создаёт копию существующего учебного плана с новыми параметрами.
 *
 * @param id Идентификатор исходного учебного плана.
 * @param payload Параметры создаваемой копии учебного плана.
 */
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

/**
 * Возвращает список учебных групп, обучающихся по указанному учебному плану.
 *
 * @param id Идентификатор учебного плана.
 * @param params Необязательные параметры фильтрации списка групп.
 */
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
