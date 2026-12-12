export type EmployeeRole = "admin" | "manager" | "methodist" | "teacher";
export type UserRole = EmployeeRole | "student" | "user";
export type ClientLifecycleStatus = "lead" | "active" | "alumni" | "archived";
export type ClientCategory = "adult" | "child";
export type ContractType =
  | "education"
  | "pdn"
  | "marketing"
  | "certificate_publication";
export type ContractStatus = "draft" | "active" | "terminated" | "expired";

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface User {
  id: number;
  username: string | null;
  email: string | null;
  first_name: string;
  last_name: string;
  middle_name: string;
  birth_date: string | null;
  primary_phone: string | null;
  phone: string | null;
  role: UserRole;
  employee_id?: number | null;
}

export interface ClientProfile {
  id: number;
  case_number?: string;
  user: User;
  birth_date?: string | null;
  notes?: string;
  certificate_publication_confirmed?: boolean;
  certificate_publication_allowed?: boolean;
  lifecycle_status?: ClientLifecycleStatus;
}

export interface EmployeeProfile {
  id: number;
  user: User;
  role: EmployeeRole;
}

export interface PersonContact {
  id: number;
  contact_type: number;
  contact_type_name: string;
  value: string;
  is_preferred: boolean;
  is_verified: boolean;
}

export interface ClientGroupMembership {
  id: number;
  group: number;
  group_name: string;
  group_status: string;
  schedule_summary: string;
  is_active: boolean;
}

export interface ContractConsentAudit {
  id: number;
  contract_number?: string;
  contract_type?: string;
  action_type: string;
  performed_at: string;
  revoked_at: string | null;
  sign_method: string;
  sign_identifier: string;
  document_version: string;
  document_effective_from?: string | null;
}

export interface ClientContract {
  id: number;
  contract_number: string;
  contract_type: ContractType;
  status: ContractStatus;
  valid_from: string;
  valid_to: string | null;
  client: number;
  subject_client: number;
  client_case_number?: string | null;
  latest_audit: ContractConsentAudit | null;
  pep_audit: ContractConsentAudit | null;
  paper_audit: ContractConsentAudit | null;
}

export interface LegalDocumentVersion {
  id: number;
  doc_type: string;
  version: string;
  title: string;
  content: string;
  content_hash: string;
  effective_from: string;
  is_active: boolean;
}

export interface ClientConsentActionPayload {
  contract_type: ContractType;
  sign_method?: "checkbox" | "sms_code" | "paper";
  document_version?: string;
  sign_identifier?: string;
  performed_at?: string | null;
  signer_client_id?: number | null;
}

/** Состояние согласия субъекта на публикацию ФИО в QR-верификации сертификатов. */
export interface MyCertificatePublicationSubject {
  client_id: number;
  full_name: string;
  is_minor: boolean;
  pdn_confirmed: boolean;
  certificate_publication_confirmed: boolean;
  can_show_public_name: boolean;
  sign_method: string | null;
  performed_at: string | null;
}

/** Входные данные для подписания или отзыва согласия по ПЭП в личном кабинете. */
export interface MyCertificatePublicationActionPayload {
  subject_client_id: number;
  enabled: boolean;
  pep_code?: string;
}

export interface ClientRevokeConsentPayload {
  contract_type: ContractType;
  sign_method?: "checkbox" | "sms_code" | "paper";
  sign_identifier?: string;
}

export interface ClientListItem {
  id: number;
  case_number?: string;
  lifecycle_status: ClientLifecycleStatus;
  notes: string;
  certificate_publication_confirmed?: boolean;
  certificate_publication_allowed?: boolean;
  created_at: string;
  user: User;
  age: number | null;
  category: ClientCategory;
  contacts: PersonContact[];
  pdn_confirmed: boolean;
  groups: ClientGroupMembership[];
  groups_count: number;
}

export interface ClientRelationshipBrief {
  id: number;
  relation_type: number;
  relation_type_name: string;
  parent_client: number;
  parent_name: string;
  parent_phone: string;
  child_client: number;
  child_name: string;
}

export interface ClientDetail extends ClientListItem {
  parents: ClientRelationshipBrief[];
  children: ClientRelationshipBrief[];
  consent_audits: ContractConsentAudit[];
}

export interface ClientListParams {
  page?: number;
  page_size?: number;
  search?: string;
  lifecycle_status?: ClientLifecycleStatus | "";
  category?: ClientCategory | "";
  pdn_confirmed?: "true" | "false" | "";
  has_groups?: "true" | "false" | "";
}

export interface ParentCreateInput {
  first_name: string;
  last_name: string;
  middle_name?: string;
  birth_date?: string | null;
  phone: string;
  email?: string | null;
}

export interface CreateClientPayload {
  is_child: boolean;
  first_name: string;
  last_name: string;
  middle_name?: string;
  birth_date?: string | null;
  phone?: string | null;
  email?: string | null;
  relation_type_id?: number | null;
  parent?: ParentCreateInput | null;
}

export interface CreateClientResponse {
  client: ClientProfile;
  parent?: ClientProfile;
}

export interface ClientUpdatePayload {
  first_name?: string;
  last_name?: string;
  middle_name?: string;
  birth_date?: string | null;
  email?: string | null;
  primary_phone?: string | null;
  lifecycle_status?: ClientLifecycleStatus;
  notes?: string;
}

export interface ConfirmPdnPayload {
  sign_method?: "checkbox" | "sms_code" | "paper" | "esia";
  document_version?: string;
  sign_identifier?: string;
}

export interface AddChildToParentPayload {
  first_name: string;
  last_name: string;
  middle_name?: string;
  birth_date: string;
  phone?: string | null;
  email?: string | null;
  relation_type_id: number;
  application_id?: number;
}
