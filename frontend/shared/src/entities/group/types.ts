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

export type StudyGroupLifecycleStatus =
  | "open_set"
  | "active"
  | "completed"
  | "archived";

export interface StudyGroupItem {
  id: number;
  code?: string;
  name: string;
  language: number;
  language_name: string | null;
  level: number | null;
  level_code: string | null;
  level_name?: string | null;
  age_category: string;
  age_category_id?: number | null;
  age_category_name?: string;
  default_teacher: number | null;
  teacher_name: string | null;
  default_classroom: number | null;
  classroom_name: string | null;
  classroom_floor?: number | null;
  study_plan?: number | null;
  study_plan_name?: string | null;
  study_plan_code?: string | null;
  schedule_summary: string;
  start_date?: string | null;
  end_date?: string | null;
  capacity: number;
  enrolled_count: number;
  lifecycle_status: StudyGroupLifecycleStatus | string;
  is_enrollment_open?: boolean;
  archived_at?: string | null;
  created_at?: string;
}

export interface GroupScheduleSlotItem {
  id: number;
  weekday: number;
  weekday_label: string;
  bell_slot_id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
}

export interface GroupRescheduledItem {
  schedule_id: number;
  lesson_number: number | null;
  topic: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  classroom_name: string | null;
  teacher_name: string | null;
  previous_scheduled_start: string | null;
  previous_scheduled_end: string | null;
  previous_classroom_name: string | null;
  previous_teacher_name: string | null;
  description: string;
  changed_at: string | null;
  is_order_violated?: boolean;
}

export interface StudyGroupDetail extends StudyGroupItem {
  lessons_count: number;
  completed_lessons_count: number;
  schedule_slots: GroupScheduleSlotItem[];
  rescheduled_lessons: GroupRescheduledItem[];
}

export interface StudyGroupStatusCounts {
  all: number;
  active: number;
  open_set: number;
  completed?: number;
  archived: number;
}

export interface StudyGroupListParams {
  page?: number;
  page_size?: number;
  language?: string | number;
  level?: string | number;
  age_category?: string | number;
  teacher?: string | number;
  status?: string;
  is_enrollment_open?: boolean | string;
  search?: string;
}

export interface StudyGroupListResponse extends PaginatedResponse<StudyGroupItem> {
  counts?: StudyGroupStatusCounts;
}

export interface GroupSlotInput {
  weekday: number;
  bell_slot_id: number;
}

export interface GroupScheduleCollision {
  date: string;
  weekday: number;
  weekday_label: string;
  bell_slot_id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
  type:
    | "teacher_busy"
    | "teacher_unavailable"
    | "classroom_busy"
    | "classroom_unavailable";
  detail: string;
}

export interface StudyGroupCollisionCheckPayload {
  study_plan_id: number;
  default_teacher_id: number;
  default_classroom_id: number;
  start_date: string;
  slots: GroupSlotInput[];
}

export interface StudyGroupCollisionCheckResponse {
  has_collisions: boolean;
  end_date: string;
  lessons_count: number;
  collisions: GroupScheduleCollision[];
}

export interface StudyGroupOccupiedSlotsPayload {
  start_date: string;
  end_date?: string | null;
  default_teacher_id?: number | null;
  default_classroom_id?: number | null;
}

export interface StudyGroupOccupiedSlotsResponse {
  occupied_slots: GroupSlotInput[];
}

export interface CreateStudyGroupPayload extends StudyGroupCollisionCheckPayload {
  code: string;
  lifecycle_status?: "open_set" | "active";
  is_enrollment_open?: boolean;
}

export interface NextGroupCodeResponse {
  code: string;
  prefix: string;
  next_number: number;
}

export interface GroupMemberItem {
  id: number;
  client_id: number;
  full_name: string;
  age: number | null;
  representative_phone: string;
  enrolled_at: string;
  is_active: boolean;
  is_access_blocked?: boolean;
  access_blocked_reason?: string;
  status: "active" | "archived";
}

export interface GroupMembersResponse {
  count: number;
  capacity: number;
  results: GroupMemberItem[];
}

export interface EligibleClientItem {
  id: number;
  full_name: string;
  phone: string;
  age: number | null;
  lifecycle_status: string;
}

export interface EligibleClientsResponse {
  count: number;
  age_from: number | null;
  age_to: number | null;
  results: EligibleClientItem[];
}

export interface GroupLessonLinkItem {
  id: number;
  title: string;
  url: string;
  order: number;
}

export interface GroupLessonHomeworkItem {
  id: number;
  title: string;
  description: string;
  order: number;
  links: GroupLessonLinkItem[];
}

export interface GroupLessonCheckpointItem {
  id: number;
  checkpoint_type: number | null;
  title: string;
  threshold_type: string;
  pass_threshold: number;
  description: string;
  order: number;
  links: GroupLessonLinkItem[];
}

export interface GroupScheduleItem {
  id: number;
  lesson_number: number | null;
  topic: string;
  description: string;
  links: GroupLessonLinkItem[];
  homeworks: GroupLessonHomeworkItem[];
  checkpoints: GroupLessonCheckpointItem[];
  teacher_id: number | null;
  teacher_name: string | null;
  classroom_id: number | null;
  classroom_name: string | null;
  bell_slot_id: number | null;
  scheduled_start_at: string;
  scheduled_end_at: string;
  status: "planned" | "completed" | "canceled";
  is_rescheduled: boolean;
  is_order_violated?: boolean;
}

export interface GroupSchedulesResponse {
  count: number;
  counts: {
    all: number;
    upcoming: number;
    completed: number;
    canceled?: number;
  };
  results: GroupScheduleItem[];
}

export interface ScheduleRescheduleCheckPayload {
  date: string;
  bell_slot_id: number;
  classroom_id?: number | null;
  teacher_id?: number | null;
}

export interface ScheduleReschedulePayload extends ScheduleRescheduleCheckPayload {
  description?: string;
}

export interface JournalLessonMeta {
  schedule_id: number;
  lesson_number: number | null;
  topic: string;
  scheduled_start_at: string;
  status: "planned" | "completed" | "canceled";
  homeworks: Array<{ id: number; title: string; order: number }>;
  checkpoints: Array<{ id: number; title: string; order: number }>;
}

export interface JournalCellData {
  comment: string;
  lesson_grade: string | null;
  homework_grades: Record<string, string>;
  checkpoint_grades: Record<string, string>;
}

export interface JournalStudentRow {
  client_id: number;
  full_name: string;
  is_access_blocked?: boolean;
  access_blocked_reason?: string;
  attended_lessons: number;
  total_past_lessons: number;
  attendance_percent: number;
  cells: Record<string, JournalCellData>;
}

export interface GroupJournalResponse {
  group_id: number;
  is_archived: boolean;
  lessons: JournalLessonMeta[];
  students: JournalStudentRow[];
}

export interface SetJournalGradePayload {
  schedule_id: number;
  client_id: number;
  target_type: "lesson" | "homework" | "checkpoint";
  target_id?: number | null;
  value: string | null;
  description?: string;
}

export interface SetJournalCommentPayload {
  schedule_id: number;
  client_id: number;
  comment: string;
}

export type ScheduleEffectiveStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "canceled";

export interface ScheduleCalendarDay {
  date: string;
  lessons_count: number;
}

export interface ScheduleCalendarResponse {
  month: string;
  max_lessons_count: number;
  days: ScheduleCalendarDay[];
}

export interface ScheduleOverviewLesson {
  id: number;
  group_id: number;
  group_code: string;
  group_name: string;
  group_archived: boolean;
  language_name: string;
  level_code: string;
  level_name: string;
  lesson_number: number | null;
  topic: string;
  teacher_id: number | null;
  teacher_name: string | null;
  classroom_id: number | null;
  classroom_name: string | null;
  classroom_capacity: number | null;
  bell_slot_id: number | null;
  scheduled_start_at: string;
  scheduled_end_at: string;
  status: "planned" | "completed" | "canceled";
  effective_status: ScheduleEffectiveStatus;
  is_rescheduled: boolean;
  is_order_violated?: boolean;
  enrolled_count: number;
  attendance_present?: number;
  attendance_marked?: number;
  attendance_total?: number;
  attendance_percent?: number | null;
}

export interface ScheduleDayLessonsResponse {
  date: string;
  count: number;
  counts: {
    all: number;
    planned: number;
    in_progress: number;
    completed: number;
    canceled: number;
  };
  results: ScheduleOverviewLesson[];
}

export interface ScheduleOccupancyResponse {
  date: string;
  bell_slots: {
    id: number;
    lesson_number: number;
    start_time: string;
    end_time: string;
  }[];
  classrooms: {
    id: number;
    name: string;
    capacity: number;
  }[];
  teachers: {
    id: number;
    full_name: string;
  }[];
  lessons: ScheduleOverviewLesson[];
}

export type ClientAttendanceStatus =
  | "present"
  | "absent_excused"
  | "absent_unexcused"
  | "planned";

export interface ClientLearningKpi {
  total_lessons: number;
  attended_lessons: number;
  excused_absences: number;
  unexcused_absences: number;
  attendance_percent: number;
}

export interface ClientPlannedAbsenceItem {
  id: number;
  absent_from: string;
  absent_to: string;
  description: string;
  status: "active" | "ended_early" | "canceled";
  groups: { id: number; code: string; name: string }[];
}

export interface ClientLearningLessonRow {
  schedule_id: number;
  group_id: number;
  group_code: string;
  group_name: string;
  lesson_number: number | null;
  topic: string;
  date: string;
  weekday_label: string;
  schedule_status: string;
  attendance_status: ClientAttendanceStatus;
  is_accounted: boolean;
  comment: string;
  lesson_grades: string[];
  homework_grades: string[];
  checkpoint_grades: string[];
}

export interface ClientLearningGroupItem {
  id: number;
  code: string;
  name: string;
  language_name: string;
  schedule_summary: string;
  is_member_active: boolean;
  lifecycle_status: string;
  has_active_absence: boolean;
  attended_count: number;
  total_count: number;
  attendance_percent: number;
  lessons: ClientLearningLessonRow[];
}

export interface ClientLearningOverviewResponse {
  kpi: ClientLearningKpi;
  planned_absences: ClientPlannedAbsenceItem[];
  active_groups: ClientLearningGroupItem[];
  completed_groups: ClientLearningGroupItem[];
}

export interface ClientLearningLessonsResponse {
  count: number;
  next: string | null;
  previous: string | null;
  attendance_percent: number;
  results: ClientLearningLessonRow[];
}
