import type { EmployeeRole, PaginatedResponse } from "./types";

export type StaffAccountStatus = "active" | "pending" | "deactivated";

export interface StaffMember {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  middle_name: string;
  full_name: string;
  email: string;
  phone: string | null;
  birth_date: string | null;
  role: EmployeeRole;
  hire_date: string | null;
  fire_date: string | null;
  is_active: boolean;
  account_status: StaffAccountStatus;
  last_login: string | null;
  created_at: string;
}

export interface StaffStatusCounts {
  all: number;
  active: number;
  pending: number;
  deactivated: number;
}

export interface StaffListResponse extends PaginatedResponse<StaffMember> {
  counts: StaffStatusCounts;
}

export interface StaffListParams {
  search?: string;
  role?: EmployeeRole | "";
  status?: "all" | StaffAccountStatus;
  page?: number;
  page_size?: number;
}

export interface StaffQualificationInput {
  language_id: number;
  level_id: number;
}

export interface CreateStaffPayload {
  first_name: string;
  last_name: string;
  middle_name?: string;
  birth_date?: string | null;
  phone?: string | null;
  email: string;
  role: EmployeeRole;
  hire_date?: string | null;
  qualifications?: StaffQualificationInput[];
}

export interface CreateStaffResponse {
  employee: StaffMember;
  invite_token: string;
  invite_path: string;
  expires_in_hours: number;
}

export interface UpdateStaffPayload {
  first_name: string;
  last_name: string;
  middle_name?: string;
  birth_date?: string | null;
  phone?: string | null;
  email: string;
  role: EmployeeRole;
  hire_date?: string | null;
}

export interface ResendInviteResponse {
  invite_token: string;
  invite_path: string;
  expires_in_hours: number;
}

export interface StaffInviteValidation {
  full_name: string;
  email: string;
  role: EmployeeRole;
  expires_at: string;
}

export interface StaffInviteAcceptPayload {
  token: string;
  password: string;
  password_confirm: string;
}
