/** Статус цифрового сертификата. */
export type CertificateStatus = "issued" | "revoked";

/** Метаданные цифрового сертификата об окончании курса. */
export interface Certificate {
  id: number;
  certificate_number: string;
  client_id: number;
  group_id: number | null;
  group_code: string;
  group_name: string;
  study_plan_id: number | null;
  study_plan_name: string;
  language_name: string;
  level_code: string;
  level_name: string;
  student_full_name: string;
  director_full_name: string;
  final_grade: string | null;
  attendance_percent: string | null;
  status: CertificateStatus;
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string;
  superseded_by_id: number | null;
}
