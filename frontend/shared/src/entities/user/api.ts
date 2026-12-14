import { z } from "zod";

import { apiClient } from "../../shared/api/axios";
import { parseApiResponse } from "../../shared/api/validate";
import {
  ClientContractSchema,
  ClientProfileSchema,
  ContractConsentAuditSchema,
  LegalDocumentVersionSchema,
  UserSchema,
} from "./schemas";
import type {
  AddChildToParentPayload,
  ClientConsentActionPayload,
  ClientContract,
  ClientDetail,
  ClientGroupMembership,
  ClientListItem,
  ClientListParams,
  ClientProfile,
  ClientRevokeConsentPayload,
  ClientUpdatePayload,
  ConfirmPdnPayload,
  ContractConsentAudit,
  CreateClientPayload,
  MyCertificatePublicationActionPayload,
  MyCertificatePublicationSubject,
  CreateClientResponse,
  LegalDocumentVersion,
  PaginatedResponse,
  User,
} from "./types";

/** Возвращает профиль текущего авторизованного пользователя. */
export async function getCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<unknown>("/users/me/");
  return parseApiResponse(UserSchema, data, "GET /users/me/");
}

/**
 * Возвращает постраничный список клиентов с поддержкой поиска и фильтров.
 *
 * @param params Необязательные параметры фильтрации и пагинации клиентов.
 */
export async function getClients(
  params?: ClientListParams,
): Promise<PaginatedResponse<ClientListItem>> {
  const { data } = await apiClient.get<PaginatedResponse<ClientListItem>>(
    "/users/clients/",
    { params },
  );
  return data;
}

/**
 * Создаёт профиль нового клиента и при необходимости связывает с представителем.
 *
 * @param payload Данные для создания клиента.
 */
export async function createClient(
  payload: CreateClientPayload,
): Promise<CreateClientResponse> {
  const { data } = await apiClient.post<CreateClientResponse>(
    "/users/clients/",
    payload,
  );
  return data;
}

/**
 * Возвращает подробную карточку клиента по его идентификатору.
 *
 * @param id Идентификатор клиента.
 */
export async function getClientById(id: number): Promise<ClientDetail> {
  const { data } = await apiClient.get<ClientDetail>(`/users/clients/${id}/`);
  return data;
}

/**
 * Частично обновляет данные карточки клиента.
 *
 * @param id Идентификатор клиента.
 * @param payload Поля клиента для обновления.
 */
export async function updateClient(
  id: number,
  payload: ClientUpdatePayload,
): Promise<ClientDetail> {
  const { data } = await apiClient.patch<ClientDetail>(
    `/users/clients/${id}/`,
    payload,
  );
  return data;
}

/**
 * Подтверждает согласие клиента на обработку персональных данных (ПДн).
 *
 * @param id Идентификатор клиента.
 * @param payload Необязательные параметры подтверждения согласия на ПДн.
 */
export async function confirmClientPdn(
  id: number,
  payload?: ConfirmPdnPayload,
): Promise<ContractConsentAudit> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/confirm-pdn/`,
    payload ?? {},
  );
  return parseApiResponse(
    ContractConsentAuditSchema,
    data,
    `POST /users/clients/${id}/confirm-pdn/`,
  );
}

/**
 * Переводит профиль клиента в архивный статус.
 *
 * @param id Идентификатор клиента.
 */
export async function archiveClient(id: number): Promise<ClientProfile> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/archive/`,
    {},
  );
  return parseApiResponse(
    ClientProfileSchema,
    data,
    `POST /users/clients/${id}/archive/`,
  );
}

/**
 * Возвращает список учебных групп, в которых состоит клиент.
 *
 * @param id Идентификатор клиента.
 */
export async function getClientGroups(
  id: number,
): Promise<ClientGroupMembership[]> {
  const { data } = await apiClient.get<ClientGroupMembership[]>(
    `/users/clients/${id}/groups/`,
  );
  return data;
}

const AddChildToParentResponseSchema = z.object({
  child: ClientProfileSchema,
  parent: ClientProfileSchema,
});

/**
 * Создаёт профиль ребёнка и привязывает его к клиенту-родителю.
 *
 * @param parentId Идентификатор клиента-родителя (законного представителя).
 * @param payload Данные создаваемого профиля ребёнка.
 */
export async function createClientChild(
  parentId: number,
  payload: AddChildToParentPayload,
): Promise<ClientProfile> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${parentId}/children/`,
    payload,
  );
  const parsed = parseApiResponse(
    AddChildToParentResponseSchema,
    data,
    `POST /users/clients/${parentId}/children/`,
  );
  return parsed.child;
}

/**
 * Возвращает актуальные версии юридических документов (оферт, согласий и политик).
 *
 * @param docType Необязательный фильтр по типу документа.
 */
export async function getLegalDocuments(
  docType?: string,
): Promise<LegalDocumentVersion[]> {
  const { data } = await apiClient.get<unknown>("/users/legal-documents/", {
    params: docType ? { doc_type: docType } : undefined,
  });
  return parseApiResponse(
    z.array(LegalDocumentVersionSchema),
    data,
    "GET /users/legal-documents/",
  );
}

/**
 * Возвращает список договоров и согласий, оформленных на клиента.
 *
 * @param id Идентификатор клиента.
 */
export async function getClientContracts(
  id: number,
): Promise<ClientContract[]> {
  const { data } = await apiClient.get<unknown>(
    `/users/clients/${id}/contracts/`,
  );
  return parseApiResponse(
    z.array(ClientContractSchema),
    data,
    `GET /users/clients/${id}/contracts/`,
  );
}

/**
 * Фиксирует подтверждение юридического согласия клиента в журнале аудита.
 *
 * @param id Идентификатор клиента.
 * @param payload Параметры подтверждаемого согласия.
 */
export async function confirmClientConsent(
  id: number,
  payload: ClientConsentActionPayload,
): Promise<ContractConsentAudit> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/confirm-consent/`,
    payload,
  );
  return parseApiResponse(
    ContractConsentAuditSchema,
    data,
    `POST /users/clients/${id}/confirm-consent/`,
  );
}

/**
 * Фиксирует отзыв ранее выданного юридического согласия клиента.
 *
 * @param id Идентификатор клиента.
 * @param payload Параметры отзываемого согласия и причина отзыва.
 */
export async function revokeClientConsent(
  id: number,
  payload: ClientRevokeConsentPayload,
): Promise<ContractConsentAudit[]> {
  const { data } = await apiClient.post<unknown>(
    `/users/clients/${id}/revoke-consent/`,
    payload,
  );
  return parseApiResponse(
    z.array(ContractConsentAuditSchema),
    data,
    `POST /users/clients/${id}/revoke-consent/`,
  );
}

/** Возвращает список субъектов и статусов согласия на публикацию ФИО в сертификатах. */
export async function getMyCertificatePublication(): Promise<
  MyCertificatePublicationSubject[]
> {
  const { data } = await apiClient.get<MyCertificatePublicationSubject[]>(
    "/users/my-certificate-publication/",
  );
  return data;
}

/**
 * Подписывает или отзывает согласие на публикацию ФИО в QR-верификации по ПЭП.
 *
 * @param payload Идентификатор субъекта, целевой статус и код подтверждения ПЭП.
 */
export async function updateMyCertificatePublication(
  payload: MyCertificatePublicationActionPayload,
): Promise<MyCertificatePublicationSubject[]> {
  const { data } = await apiClient.post<MyCertificatePublicationSubject[]>(
    "/users/my-certificate-publication/",
    payload,
  );
  return data;
}

/** Результат самостоятельного отзыва согласия на обработку ПДн. */
export interface SelfRevokePdnResult {
  revoked_count: number;
  anonymized: boolean;
  active_legal_bases: string[];
}

/**
 * Самостоятельно отзывает согласие клиента (или его ребёнка) на обработку ПДн (152-ФЗ).
 *
 * @param payload Необязательный идентификатор субъекта и способ подписания.
 */
export async function revokeMyPdn(payload?: {
  subject_client_id?: number;
  sign_method?: string;
}): Promise<SelfRevokePdnResult> {
  const { data } = await apiClient.post<SelfRevokePdnResult>(
    "/users/me/revoke-pdn/",
    payload ?? {},
  );
  return data;
}

/** Статус заявки на восстановление аккаунта. */
export type AccountRecoveryRequestStatus = "pending" | "approved" | "rejected";

/** Заявка клиента на восстановление аккаунта из архива. */
export interface AccountRecoveryRequest {
  id: number;
  matched_client_id: number | null;
  matched_client_anonymized: boolean;
  matched_client_purge_after: string | null;
  last_name: string;
  first_name: string;
  middle_name: string;
  last_email: string;
  last_phone: string;
  contact: string;
  comment: string;
  status: AccountRecoveryRequestStatus;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  review_note: string;
  created_at: string;
}

/** Полезная нагрузка для подачи заявки на восстановление аккаунта с портала клиента. */
export interface AccountRecoveryRequestCreatePayload {
  last_name: string;
  first_name: string;
  middle_name?: string;
  last_email?: string;
  last_phone?: string;
  contact: string;
  comment?: string;
}

/**
 * Отправляет заявку клиента на восстановление архивного аккаунта.
 *
 * @param payload Данные анкеты восстановления с экрана входа клиентского портала.
 */
export async function submitAccountRecoveryRequest(
  payload: AccountRecoveryRequestCreatePayload,
): Promise<{ id: number; status: AccountRecoveryRequestStatus }> {
  const { data } = await apiClient.post<{
    id: number;
    status: AccountRecoveryRequestStatus;
  }>("/users/recovery-requests/", payload);
  return data;
}

/**
 * Загружает список заявок на восстановление аккаунтов для CRM.
 *
 * @param params Параметры фильтрации и пагинации.
 */
export async function getAccountRecoveryRequests(params?: {
  status?: AccountRecoveryRequestStatus;
  page?: number;
}): Promise<PaginatedResponse<AccountRecoveryRequest>> {
  const { data } = await apiClient.get<PaginatedResponse<AccountRecoveryRequest>>(
    "/users/recovery-requests/",
    { params },
  );
  return data;
}

/**
 * Подтверждает заявку на восстановление аккаунта и разблокирует профиль клиента.
 *
 * @param id Идентификатор заявки на восстановление.
 * @param payload Уточнённые данные клиента для восстановления.
 */
export async function approveAccountRecoveryRequest(
  id: number,
  payload: {
    client_id?: number | null;
    email?: string;
    first_name?: string;
    last_name?: string;
    middle_name?: string;
    primary_phone?: string | null;
    review_note?: string;
  },
): Promise<AccountRecoveryRequest> {
  const { data } = await apiClient.post<AccountRecoveryRequest>(
    `/users/recovery-requests/${id}/approve/`,
    payload,
  );
  return data;
}

/**
 * Отклоняет заявку на восстановление аккаунта в CRM.
 *
 * @param id Идентификатор заявки на восстановление.
 * @param reviewNote Причина отклонения.
 */
export async function rejectAccountRecoveryRequest(
  id: number,
  reviewNote?: string,
): Promise<AccountRecoveryRequest> {
  const { data } = await apiClient.post<AccountRecoveryRequest>(
    `/users/recovery-requests/${id}/reject/`,
    { review_note: reviewNote ?? "" },
  );
  return data;
}
