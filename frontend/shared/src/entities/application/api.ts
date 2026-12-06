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
  ApplicationCreateClientPayload,
  ApplicationCreateClientResponse,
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

/**
 * Отправляет публичную заявку на обучение от гостевого заявителя.
 *
 * @param payload Данные публичной заявки.
 */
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

/**
 * Возвращает список заявок на обучение с учётом фильтров.
 *
 * @param params Необязательные параметры фильтрации списка заявок.
 */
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

/**
 * Возвращает подробную карточку заявки по её идентификатору.
 *
 * @param id Идентификатор заявки.
 */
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

/**
 * Частично обновляет данные заявки на обучение.
 *
 * @param id Идентификатор заявки.
 * @param payload Поля заявки для обновления.
 */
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

/**
 * Возвращает краткий список связанных заявок для указанной заявки.
 *
 * @param id Идентификатор заявки.
 */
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

/**
 * Переводит заявку в новый статус по правилам воронки.
 *
 * @param id Идентификатор заявки.
 * @param payload Данные перехода статуса заявки.
 */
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

/**
 * Создаёт профиль клиента из данных заявки на обучение.
 *
 * @param id Идентификатор заявки.
 * @param payload Параметры создания клиента из заявки.
 */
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

/**
 * Зачисляет заявителя по заявке в выбранную учебную группу.
 *
 * @param id Идентификатор заявки.
 * @param payload Данные зачисления в учебную группу.
 */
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

/**
 * Создаёт дубликат существующей заявки на обучение.
 *
 * @param id Идентификатор исходной заявки.
 */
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

/**
 * Добавляет заметку сотрудника в журнал аудита заявки.
 *
 * @param id Идентификатор заявки.
 * @param payload Текст и параметры добавляемой заметки.
 */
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

/**
 * Берёт заявку в работу, устанавливая блокировку на текущего сотрудника.
 *
 * @param id Идентификатор заявки.
 */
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

/**
 * Снимает блокировку обработки с указанной заявки.
 *
 * @param id Идентификатор заявки.
 */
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
