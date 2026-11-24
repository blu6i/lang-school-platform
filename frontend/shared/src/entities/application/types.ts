import type { ClientDetail, ClientProfile } from "../user/types";

export type ApplicationStatus =
  | "new"
  | "in_review"
  | "on_hold"
  | "approved"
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
  previous_status: string | null;
  new_status: string;
  description: string;
  changed_employee: number | null;
  changed_employee_name?: string | null;
  changed_at: string;
}

export interface GroupApplication {
  id: number;
  guest_applicant: GuestApplicant | null;
  client_applicant: number | null;
  target_guest_child: GuestChild | null;
  target_client_child: number | null;
  converted_client: number | null;
  submission_channel: "website" | "cabinet" | "crm";
  created_employee: number | null;
  target_language: number | null;
  target_level: number | null;
  client_description: string;
  target_group: number | null;
  current_status: ApplicationStatus;
  submitted_at: string;
  locked_by: number | null;
  locked_by_name: string | null;
  locked_at: string | null;
  is_locked_by_me: boolean;
  can_take_in_work: boolean;
  is_readonly: boolean;
  audits: GroupApplicationAudit[];
}

export interface RelatedApplicationBrief {
  id: number;
  current_status: ApplicationStatus;
  submission_channel: string;
  target_language: number | null;
  target_level: number | null;
  target_group: number | null;
  target_group_name: string | null;
  applicant_name?: string;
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
  birth_date: string;
  phone?: string | null;
  email?: string | null;
  relation_type_id?: number | null;
  parent?: {
    first_name: string;
    last_name: string;
    middle_name?: string;
    birth_date?: string | null;
    phone: string;
    email?: string | null;
  } | null;
}

export interface ApplicationCreateClientResponse {
  application: GroupApplicationDetail;
  client: ClientProfile;
  parent?: ClientProfile;
}

export interface ApplicationEnrollPayload {
  group_id?: number | null;
  client_id?: number | null;
}

export interface ApplicationEnrollResponse {
  group_member_id: number;
  client_id: number;
  group_id: number;
  is_active: boolean;
  has_pdn_consent: boolean;
}

export interface ApplicationNotePayload {
  description: string;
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
  marketing_consent_accepted?: boolean;
  marketing_document_version?: string;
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
  target_language_id?: number | null;
  target_level_id?: number | null;
  client_description?: string;
  client_applicant_id?: number | null;
  target_client_child_id?: number | null;
  converted_client_id?: number | null;
}

export interface ApplicationStatusTransitionPayload {
  new_status: ApplicationStatus;
  description?: string;
  release_lock?: boolean;
}

export interface Enrollment {
  id: number;
  student_id: number;
  group_id: number;
  enrolled_at: string;
}
