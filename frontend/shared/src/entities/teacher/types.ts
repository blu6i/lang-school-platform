import type { StudyGroupItem } from "../group/types";
import type { PaginatedResponse } from "../user/types";

export type TeacherStatus = "active" | "vacation" | "sick_leave" | "archived";

export interface TeacherQualification {
  id: number;
  language: number;
  language_code: string;
  language_name: string;
  level: number;
  level_code: string;
  level_name: string;
}

export interface TeacherUnavailabilityAudit {
  id: number;
  unavailability_type: "vacation" | "sick_leave";
  unavailable_from: string;
  unavailable_to: string;
  description: string;
  registered_employee: number | null;
  registered_employee_name: string | null;
  created_at: string;
}

export interface TeacherListItem {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  middle_name: string;
  full_name: string;
  birth_date: string | null;
  age: number | null;
  phone: string;
  email: string | null;
  role: string;
  is_active: boolean;
  status: TeacherStatus;
  active_unavailability: TeacherUnavailabilityAudit | null;
  qualifications: TeacherQualification[];
  created_at: string;
  groups_count?: number;
}

export interface TeacherDetail extends TeacherListItem {
  groups_count: number;
  invite_token?: string;
  invite_path?: string;
  expires_in_hours?: number;
}

export interface TeacherStatusCounts {
  all: number;
  active: number;
  vacation: number;
  sick_leave: number;
  archived: number;
}

export interface TeacherListResponse extends PaginatedResponse<TeacherListItem> {
  counts: TeacherStatusCounts;
}

export interface TeacherListParams {
  search?: string;
  status?: TeacherStatus | "all";
  language?: string;
  level?: string;
  page?: number;
  page_size?: number;
}

export interface TeacherQualificationInput {
  language: number;
  level: number;
}

export interface CreateTeacherPayload {
  first_name: string;
  last_name: string;
  middle_name?: string | null;
  birth_date: string;
  phone: string;
  email: string;
  qualifications?: TeacherQualificationInput[];
}

export interface UpdateTeacherPayload {
  first_name?: string;
  last_name?: string;
  middle_name?: string | null;
  birth_date?: string;
  phone?: string;
  email?: string | null;
}

export interface ChangeTeacherStatusPayload {
  status: TeacherStatus;
  unavailable_from?: string | null;
  unavailable_to?: string | null;
  description?: string;
}

export type TeacherAvailabilityCellStatus = "available" | "vacation" | "sick_leave";

export interface TeacherAvailabilityCell {
  date: string;
  status: TeacherAvailabilityCellStatus;
  description: string;
}

export interface TeacherAvailabilityRow {
  slot_id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
  cells: TeacherAvailabilityCell[];
}

export interface TeacherAvailabilityResponse {
  date_from: string;
  date_to: string;
  dates: string[];
  rows: TeacherAvailabilityRow[];
}

export interface TeacherGroupsParams {
  search?: string;
  status?: string;
  page?: number;
  page_size?: number;
}

export type TeacherGroupsResponse = PaginatedResponse<StudyGroupItem>;
