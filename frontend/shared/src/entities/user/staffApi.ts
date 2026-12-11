import { apiClient, type StoredTokens } from "../../shared/api/axios";
import type {
  CreateStaffPayload,
  CreateStaffResponse,
  ResendInviteResponse,
  StaffInviteAcceptPayload,
  StaffInviteValidation,
  StaffListParams,
  StaffListResponse,
  StaffMember,
  UpdateStaffPayload,
} from "./staffTypes";

/**
 * Загружает список сотрудников CRM с фильтрацией по статусу, роли и поиску.
 *
 * @param params Параметры фильтрации и пагинации списка сотрудников.
 */
export async function getStaffList(
  params?: StaffListParams,
): Promise<StaffListResponse> {
  const { data } = await apiClient.get<StaffListResponse>("/users/staff/", {
    params,
  });
  return data;
}

/**
 * Создаёт нового сотрудника CRM без пароля и возвращает одноразовую ссылку-приглашение.
 *
 * @param payload Данные создаваемого сотрудника.
 */
export async function createStaffMember(
  payload: CreateStaffPayload,
): Promise<CreateStaffResponse> {
  const { data } = await apiClient.post<CreateStaffResponse>(
    "/users/staff/",
    payload,
  );
  return data;
}

/**
 * Обновляет данные и роль сотрудника CRM.
 *
 * @param id Идентификатор профиля сотрудника.
 * @param payload Обновлённые поля сотрудника.
 */
export async function updateStaffMember(
  id: number,
  payload: UpdateStaffPayload,
): Promise<StaffMember> {
  const { data } = await apiClient.patch<StaffMember>(
    `/users/staff/${id}/`,
    payload,
  );
  return data;
}

/**
 * Перевыпускает одноразовую ссылку-приглашение для неактивированного сотрудника.
 *
 * @param id Идентификатор профиля сотрудника.
 */
export async function resendStaffInvite(
  id: number,
): Promise<ResendInviteResponse> {
  const { data } = await apiClient.post<ResendInviteResponse>(
    `/users/staff/${id}/resend-invite/`,
  );
  return data;
}

/**
 * Деактивирует доступ сотрудника в CRM и отзывает его активные сессии.
 *
 * @param id Идентификатор профиля сотрудника.
 */
export async function deactivateStaffMember(id: number): Promise<StaffMember> {
  const { data } = await apiClient.post<StaffMember>(
    `/users/staff/${id}/deactivate/`,
  );
  return data;
}

/**
 * Восстанавливает доступ ранее деактивированного сотрудника.
 *
 * @param id Идентификатор профиля сотрудника.
 */
export async function restoreStaffMember(id: number): Promise<StaffMember> {
  const { data } = await apiClient.post<StaffMember>(
    `/users/staff/${id}/restore/`,
  );
  return data;
}

/**
 * Принудительно завершает все активные JWT-сессии сотрудника.
 *
 * @param id Идентификатор профиля сотрудника.
 */
export async function resetStaffSessions(
  id: number,
): Promise<{ detail: string }> {
  const { data } = await apiClient.post<{ detail: string }>(
    `/users/staff/${id}/reset-sessions/`,
  );
  return data;
}

/**
 * Проверяет валидность одноразового токена приглашения сотрудника.
 *
 * @param token Сырой токен из URL приглашения.
 */
export async function validateStaffInvite(
  token: string,
): Promise<StaffInviteValidation> {
  const { data } = await apiClient.get<StaffInviteValidation>(
    "/auth/invite/validate",
    { params: { token } },
  );
  return data;
}

/**
 * Устанавливает пароль по токену приглашения и возвращает JWT-токены для входа в CRM.
 *
 * @param payload Токен приглашения, пароль и подтверждение пароля.
 */
export async function acceptStaffInvite(
  payload: StaffInviteAcceptPayload,
): Promise<StoredTokens> {
  const { data } = await apiClient.post<StoredTokens>(
    "/auth/invite/accept",
    payload,
  );
  return data;
}
