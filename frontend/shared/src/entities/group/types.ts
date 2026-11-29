import type { PaginatedResponse } from "../user/types";

export interface Curriculum {
  id: number;
  title: string;
  language_id: number;
  level_id: number;
  total_hours: number;
}

export interface Group {
  id: number;
  name: string;
  curriculum_id: number;
  teacher_id: number;
  classroom_id: number | null;
  study_format_id: number;
  start_date: string;
  end_date: string | null;
  max_students: number;
}

export interface StudyGroupItem {
  id: number;
  name: string;
  language: number;
  language_name: string | null;
  level: number | null;
  level_code: string | null;
  age_category: string;
  default_teacher: number | null;
  teacher_name: string | null;
  default_classroom: number | null;
  classroom_name: string | null;
  study_plan?: number | null;
  study_plan_name?: string | null;
  schedule_summary: string;
  capacity: number;
  enrolled_count: number;
  lifecycle_status: string;
  created_at?: string;
}

export interface StudyGroupListParams {
  page?: number;
  language?: number;
  level?: number;
  age_category?: string;
  status?: string;
  search?: string;
}

export type StudyGroupListResponse = PaginatedResponse<StudyGroupItem>;
