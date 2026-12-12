import { apiClient } from "../../shared/api/axios";
import type { Certificate, CertificateVerificationInfo } from "./types";

/** Возвращает список сертификатов текущего пользователя клиентского портала и его детей. */
export async function getCertificates(): Promise<Certificate[]> {
  const { data } = await apiClient.get<Certificate[]>("/education/my-certificates/");
  return data;
}

/**
 * Возвращает список сертификатов конкретного клиента для CRM.
 *
 * @param clientId Идентификатор клиента.
 * @param groupId Необязательный идентификатор учебной группы для фильтрации.
 */
export async function getClientCertificates(
  clientId: number,
  groupId?: number,
): Promise<Certificate[]> {
  const { data } = await apiClient.get<Certificate[]>(
    `/education/clients/${clientId}/certificates/`,
    { params: groupId ? { group_id: groupId } : undefined },
  );
  return data;
}

/**
 * Возвращает список сертификатов по учебной группе.
 *
 * @param groupId Идентификатор учебной группы.
 */
export async function getGroupCertificates(groupId: number): Promise<Certificate[]> {
  const { data } = await apiClient.get<Certificate[]>(
    `/education/groups/${groupId}/certificates/`,
  );
  return data;
}

/**
 * Загружает PNG-предпросмотр сертификата в виде бинарного объекта Blob.
 *
 * @param certificateId Идентификатор сертификата.
 */
export async function previewCertificatePng(certificateId: number): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(
    `/education/certificates/${certificateId}/preview/`,
    { responseType: "blob" },
  );
  return data;
}

/**
 * Загружает PDF-файл сертификата в виде бинарного объекта Blob.
 *
 * @param certificateId Идентификатор сертификата.
 * @param options Дополнительные параметры скачивания (например, без печати и подписи).
 */
export async function downloadCertificatePdf(
  certificateId: number,
  options?: { unsigned?: boolean },
): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(
    `/education/certificates/${certificateId}/download/`,
    {
      params: options?.unsigned ? { unsigned: "1" } : undefined,
      responseType: "blob",
    },
  );
  return data;
}

/**
 * Аннулирует действительный сертификат с указанием причины (только руководитель).
 *
 * @param certificateId Идентификатор сертификата.
 * @param reason Причина аннулирования.
 */
export async function revokeCertificate(
  certificateId: number,
  reason: string,
): Promise<Certificate> {
  const { data } = await apiClient.post<Certificate>(
    `/education/certificates/${certificateId}/revoke/`,
    { reason },
  );
  return data;
}

/**
 * Перевыпускает действительный сертификат с актуальными данными клиента и школы (только руководитель).
 *
 * @param certificateId Идентификатор перевыпускаемого сертификата.
 * @param reason Причина перевыпуска.
 */
export async function reissueCertificate(
  certificateId: number,
  reason: string,
): Promise<Certificate> {
  const { data } = await apiClient.post<Certificate>(
    `/education/certificates/${certificateId}/reissue/`,
    { reason },
  );
  return data;
}

/**
 * Выполняет публичную проверку подлинности сертификата по токену из QR-кода.
 *
 * @param token Криптостойкий токен верификации из ссылки QR-кода.
 */
export async function verifyCertificate(
  token: string,
): Promise<CertificateVerificationInfo> {
  const { data } = await apiClient.get<CertificateVerificationInfo>(
    `/education/certificates/verify/${encodeURIComponent(token)}/`,
  );
  return data;
}
