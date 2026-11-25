export interface Language {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface Level {
  id: number;
  code: string;
  name: string;
  order: number;
  is_active: boolean;
}

export interface ClassroomUnavailabilityAudit {
  id: number;
  classroom: number;
  unavailable_from: string;
  unavailable_to: string;
  description: string;
  employee: number | null;
  employee_name: string | null;
  created_at: string;
}

export interface ClassroomEquipmentLink {
  id: number;
  classroom: number;
  equipment_type: number;
  equipment_code: string;
  equipment_name: string;
  quantity: number;
  created_at: string;
}

export interface ClassroomGroupItem {
  id: number;
  name: string;
  language_name: string | null;
  level_name: string | null;
  teacher_name: string | null;
  schedule_summary: string;
  capacity: number;
  members_count: number;
  lifecycle_status: "open_set" | "active" | "archived";
}

export interface ClassroomAvailabilityCell {
  date: string;
  status: "unavailable" | "repair";
}

export interface ClassroomAvailabilityRow {
  slot_id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
  cells: ClassroomAvailabilityCell[];
}

export interface ClassroomAvailabilityMatrix {
  date_from: string;
  date_to: string;
  dates: string[];
  rows: ClassroomAvailabilityRow[];
}

export interface Classroom {
  id: number;
  name: string;
  floor: number | null;
  area_sqm: string | null;
  capacity: number | null;
  is_active: boolean;
  is_under_repair?: boolean;
  active_repair?: ClassroomUnavailabilityAudit | null;
  equipment_count?: number;
  equipment_items?: ClassroomEquipmentLink[];
  groups_count?: number;
}

export interface StudyFormat {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export type ContactValidationType = "phone" | "bigint" | "string_255";

export interface ContactType {
  id: number;
  code: string;
  name: string;
  validation_type: ContactValidationType;
  is_active: boolean;
}

export interface RelationType {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface AgeCategory {
  id: number;
  code: string;
  name: string;
  age_from: number;
  age_to: number;
  is_active: boolean;
}

export interface ClassroomEquipment {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface CheckpointType {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface StaffPosition {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface TeacherEmploymentType {
  id: number;
  code: string;
  name: string;
  hours_per_week: number;
  is_active: boolean;
}

export interface BellSchedule {
  id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

export interface SchoolContact {
  id?: number;
  contact_type: number;
  contact_type_name?: string;
  value: string;
  order?: number;
}

export interface SchoolInfo {
  id: number;
  full_name: string;
  short_name: string;
  address: string;
  postal_code: string;
  contacts: SchoolContact[];
}

export interface SchoolInfoUpdatePayload {
  full_name: string;
  short_name: string;
  address: string;
  postal_code: string;
  contacts: Array<{
    contact_type: number;
    value: string;
    order?: number;
  }>;
}

export interface JournalSpecialSymbol {
  id: number;
  symbol: string;
  name: string;
  comment: string;
  is_active: boolean;
}
