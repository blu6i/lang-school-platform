export type ApplicationStatus = "new" | "in_progress" | "enrolled" | "rejected";

export interface Application {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  language_id: number;
  level_id: number | null;
  study_format_id: number | null;
  status: ApplicationStatus;
  comment: string;
  created_at: string;
}

export interface ApplicationCreatePayload {
  full_name: string;
  email: string;
  phone: string;
  language_id: number;
  level_id?: number;
  study_format_id?: number;
  comment?: string;
}

export interface Enrollment {
  id: number;
  student_id: number;
  group_id: number;
  enrolled_at: string;
}
