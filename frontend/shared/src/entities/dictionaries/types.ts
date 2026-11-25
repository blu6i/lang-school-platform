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

export interface Classroom {
  id: number;
  name: string;
  capacity: number;
  is_online: boolean;
  is_active: boolean;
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
