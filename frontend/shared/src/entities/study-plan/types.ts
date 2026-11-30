import type { PaginatedResponse } from "../user/types";

export interface StudyPlanLink {
  id: number;
  title: string;
  url: string;
  order: number;
}

export interface StudyPlanLinkPayload {
  title: string;
  url: string;
}

export interface StudyPlanHomework {
  id: number;
  title: string;
  description: string;
  order: number;
  links: StudyPlanLink[];
}

export interface StudyPlanHomeworkPayload {
  title: string;
  description?: string;
  links?: StudyPlanLinkPayload[];
}

export interface StudyPlanCheckpoint {
  id: number;
  title: string;
  description: string;
  order: number;
  links: StudyPlanLink[];
}

export interface StudyPlanCheckpointPayload {
  title: string;
  description?: string;
  links?: StudyPlanLinkPayload[];
}

export interface StudyPlanLesson {
  id: number;
  lesson_number: number;
  topic: string;
  description: string;
  links: StudyPlanLink[];
  homeworks: StudyPlanHomework[];
  checkpoints: StudyPlanCheckpoint[];
}

export interface StudyPlanLessonPayload {
  topic: string;
  description?: string;
  links?: StudyPlanLinkPayload[];
  homeworks?: StudyPlanHomeworkPayload[];
  checkpoints?: StudyPlanCheckpointPayload[];
}

export interface StudyPlanEquipmentItem {
  id: number;
  equipment_type: number;
  code: string;
  name: string;
  order: number;
}

export interface StudyPlanListItem {
  id: number;
  name: string;
  code: string;
  language: number;
  language_name: string;
  level: number;
  level_code: string;
  level_name: string;
  age_category: number;
  age_category_name: string;
  age_category_from: number;
  age_category_to: number;
  max_students: number | null;
  lessons_count: number;
  groups_count: number;
  active_groups_count: number;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
}

export interface StudyPlanDetail extends StudyPlanListItem {
  description: string;
  equipment: StudyPlanEquipmentItem[];
  lessons: StudyPlanLesson[];
}

export interface StudyPlanCreatePayload {
  name: string;
  code: string;
  language: number;
  level: number;
  age_category: number;
  max_students?: number | null;
  description?: string;
  equipment_ids?: number[];
  lessons?: StudyPlanLessonPayload[];
}

export interface StudyPlanCopyPayload {
  name: string;
  code: string;
}

export type StudyPlanStatusTab = "all" | "active" | "archived";

export interface StudyPlanListParams {
  page?: number;
  page_size?: number;
  status?: StudyPlanStatusTab;
  language?: number | string;
  level?: number | string;
  age_category?: number | string;
  search?: string;
}

export interface StudyPlanListCounts {
  all: number;
  active: number;
  archived: number;
}

export interface StudyPlanListResponse extends PaginatedResponse<StudyPlanListItem> {
  counts: StudyPlanListCounts;
}

export interface StudyPlanGroupsParams {
  page?: number;
  status?: string;
  search?: string;
}
