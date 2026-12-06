import { apiClient } from "../../shared/api/axios";
import type { Certificate } from "./types";

/** Возвращает список сертификатов текущего пользователя. */
export async function getCertificates(): Promise<Certificate[]> {
  const { data } = await apiClient.get<Certificate[]>("/admissions/certificates/");
  return data;
}

/**
 * Загружает PDF-файл сертификата в виде бинарного объекта Blob.
 *
 * @param certificateId Идентификатор сертификата.
 */
export async function downloadCertificatePdf(certificateId: number): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(
    `/admissions/certificates/${certificateId}/download/`,
    { responseType: "blob" },
  );
  return data;
}
