import type { ClientDetail } from "../user/types";

export type ApplicationStatus =
  | "new"
  | "in_progress"
  | "approved"
  | "enrolled"
  | "rejected"
  | "canceled";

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

export interface GuestApplicant {
  id: number;
  first_name: string;
  last_name: string;
  middle_name: string;
  birth_date: string | null;
  phone: string;
  email: string;
  created_at: string;
}

export interface GuestChild {
  id: number;
  first_name: string;
  last_name: string;
  middle_name: string;
  birth_date: string;
  relation_type: number;
}

export interface GroupApplicationAudit {
  id: number;
  previous_status: string;
  new_status: string;
  rejection_reason: string;
  description: string;
  changed_employee: number | null;
  changed_at: string;
}

export interface GroupApplication {
  id: number;
  guest_applicant: GuestApplicant | null;
  client_applicant: number | null;
  target_guest_child: GuestChild | null;
  target_client_child: number | null;
  converted_client: number | null;
  submission_channel: "public" | "cabinet" | "crm";
  created_employee: number | null;
  target_language: number;
  target_level: number | null;
  client_description: string;
  target_group: number | null;
  current_status: ApplicationStatus;
  rejection_reason: string;
  submitted_at: string;
  audits: GroupApplicationAudit[];
}

export interface RelatedApplicationBrief {
  id: number;
  current_status: ApplicationStatus;
  submission_channel: string;
  target_language: number;
  target_level: number | null;
  target_group: number | null;
  target_group_name: string | null;
  submitted_at: string;
}

export interface GroupApplicationDetail extends GroupApplication {
  target_group_name: string | null;
  has_existing_client: boolean;
  matched_client_id: number | null;
  matched_client: ClientDetail | null;
  related_applications: RelatedApplicationBrief[];
}

export interface ApplicationCreateClientPayload {
  is_child?: boolean;
  first_name: string;
  last_name: string;
  middle_name?: string;
  birth_date?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface ApplicationEnrollPayload {
  group_id?: number | null;
  client_id?: number | null;
}

export interface ApplicationNotePayload {
  description: string;
}

export interface ApplicationNotification {
  id: number;
  application_id: number;
  applicant_name: string;
  phone: string;
  submitted_at: string;
  is_read: boolean;
}

export interface NotificationsResponse {
  unread_count: number;
  results: ApplicationNotification[];
}

export interface PublicApplicationCreatePayload {
  first_name: string;
  last_name?: string;
  middle_name?: string;
  birth_date?: string | null;
  phone: string;
  email?: string;
  target_language_id?: number | null;
  target_level_id?: number | null;
  target_group_id?: number | null;
  client_description?: string;
  consent_accepted: boolean;
  sign_method?: "checkbox" | "sms_code" | "paper" | "esia";
  document_version?: string;
  child?: {
    first_name: string;
    last_name: string;
    middle_name?: string;
    birth_date: string;
    relation_type_id: number;
  } | null;
}

export interface ApplicationUpdatePayload {
  target_group_id?: number | null;
  target_language_id?: number;
  target_level_id?: number | null;
  client_description?: string;
}

export interface ApplicationStatusTransitionPayload {
  new_status: ApplicationStatus;
  rejection_reason?: string;
  description?: string;
}

export interface Enrollment {
  id: number;
  student_id: number;
  group_id: number;
  enrolled_at: string;
}
