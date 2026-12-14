/** Тональность карточки KPI или статуса на рабочем столе. */
export type DashboardTone = "info" | "success" | "warning" | "danger" | "neutral";

/** Карточка ключевого показателя рабочего стола сотрудника. */
export interface DashboardKpiItem {
  key: string;
  title: string;
  value: number | string;
  subtitle: string;
  subtitle_tone?: DashboardTone;
  tone: DashboardTone;
}

/** Элемент очереди уведомлений и задач администратора. */
export interface ManagerNotificationItem {
  id: string;
  category: "application" | "consent" | "schedule" | "truancy" | "graduation";
  priority_rank: number;
  sort_at: string;
  priority: "critical" | "urgent" | "planned";
  priority_label: string;
  title: string;
  subtitle: string;
  status?: string;
  status_label: string;
  action_label: string;
  action_url: string;
}

/** Открытый набор в группу для администратора. */
export interface ManagerOpenGroupItem {
  group_id: number;
  code: string;
  name: string;
  language_name: string;
  schedule_summary: string;
  start_date: string | null;
  days_until_start: number | null;
  members_count: number;
  capacity: number;
  free_seats: number;
  missing_consents_count: number;
  action_url: string;
}

/** Урок преподавателя на сегодня. */
export interface TeacherTodayLessonItem {
  schedule_id: number;
  group_id: number;
  group_code: string;
  time_range: string;
  classroom_name: string;
  lesson_number: number | null;
  topic: string;
  blocked_students_count: number;
  status_label: string;
  status_tone: DashboardTone;
  action_url: string;
}

/** Незаполненный журнал преподавателя. */
export interface TeacherUnfilledJournalItem {
  schedule_id: number;
  group_id: number;
  group_code: string;
  date_label: string;
  time_range: string;
  filled_count: number;
  total_count: number;
  is_today: boolean;
  action_url: string;
}

/** Сводка по направлению (языку) для руководителя. */
export interface DirectorDirectionItem {
  language_id: number | null;
  language_name: string;
  active_groups: number;
  open_groups: number;
  students_count: number;
  capacity_sum: number;
  fill_percent: number;
  status_label: string;
  status_tone: DashboardTone;
  action_url: string;
}

/** Открытый набор для руководителя. */
export interface DirectorOpenGroupItem {
  group_id: number;
  code: string;
  name: string;
  language_name: string;
  teacher_name: string;
  start_date: string | null;
  days_until_start: number | null;
  members_count: number;
  capacity: number;
  fill_percent: number;
  risk_label: string;
  risk_tone: DashboardTone;
  action_url: string;
}

/** Исключение, требующее решения руководителя. */
export interface DirectorDecisionItem {
  id: string;
  type_label: string;
  tone: DashboardTone;
  title: string;
  subtitle: string;
  action_label: string;
  action_url: string;
}

/** Группа в зоне риска для методиста. */
export interface MethodistRiskGroupItem {
  group_id: number;
  code: string;
  name: string;
  language_id: number | null;
  language_name: string;
  teacher_name: string;
  study_plan_name: string;
  avg_grade: number | null;
  absence_percent: number;
  reason_label: string;
  tone: DashboardTone;
  action_url: string;
}

/** Учебный план в списке методиста. */
export interface MethodistStudyPlanItem {
  study_plan_id: number;
  code: string;
  name: string;
  language_name: string;
  lessons_count: number;
  groups_count: number;
  is_active: boolean;
  needs_attention: boolean;
  status_label: string;
  tone: DashboardTone;
  action_url: string;
}

export interface ManagerDashboardPayload {
  role: "manager";
  kpis: DashboardKpiItem[];
  notifications: ManagerNotificationItem[];
  open_groups: ManagerOpenGroupItem[];
}

export interface TeacherDashboardPayload {
  role: "teacher";
  kpis: DashboardKpiItem[];
  today_lessons: TeacherTodayLessonItem[];
  unfilled_journals: TeacherUnfilledJournalItem[];
}

/** Активный ученик в списке расшифровки KPI руководителя. */
export interface DirectorActiveStudentItem {
  client_id: number;
  full_name: string;
  groups: string[];
  action_url: string;
}

/** Наполненность активной группы в расшифровке KPI руководителя. */
export interface DirectorGroupFillItem {
  group_id: number;
  code: string;
  name: string;
  language_name: string;
  members_count: number;
  capacity: number;
  fill_percent: number;
  action_url: string;
}

/** Заявка за последние 30 дней в расшифровке конверсии заявок. */
export interface DirectorConversionApplicationItem {
  application_id: number;
  applicant_name: string;
  group_code: string;
  status: string;
  status_label: string;
  tone: DashboardTone;
  action_url: string;
}

export interface DirectorDashboardPayload {
  role: "admin";
  kpis: DashboardKpiItem[];
  directions: DirectorDirectionItem[];
  open_groups: DirectorOpenGroupItem[];
  decisions: DirectorDecisionItem[];
  active_students: DirectorActiveStudentItem[];
  active_groups_fill: DirectorGroupFillItem[];
  conversion_applications: DirectorConversionApplicationItem[];
}

export interface MethodistDashboardPayload {
  role: "methodist";
  kpis: DashboardKpiItem[];
  risk_groups: MethodistRiskGroupItem[];
  study_plans: MethodistStudyPlanItem[];
  languages: Array<{ id: number; name: string }>;
}

/** Объединённый ответ рабочего стола сотрудника CRM. */
export type StaffDashboardResponse =
  | ManagerDashboardPayload
  | TeacherDashboardPayload
  | DirectorDashboardPayload
  | MethodistDashboardPayload;
