import { apiClient } from "../../shared/api/axios";
import type { Certificate } from "./types";

export async function getCertificates(): Promise<Certificate[]> {
  const { data } = await apiClient.get<Certificate[]>("/admissions/certificates/");
  return data;
}

export async function downloadCertificatePdf(certificateId: number): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(
    `/admissions/certificates/${certificateId}/download/`,
    { responseType: "blob" },
  );
  return data;
}
