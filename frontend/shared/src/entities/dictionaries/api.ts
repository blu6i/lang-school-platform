import { apiClient } from "../../shared/api/axios";
import type {
  AgeCategory,
  BellSchedule,
  CheckpointType,
  Classroom,
  ClassroomAvailabilityMatrix,
  ClassroomEquipment,
  ClassroomEquipmentLink,
  ClassroomGroupItem,
  ClassroomUnavailabilityAudit,
  ContactType,
  ContactValidationType,
  JournalSpecialSymbol,
  Language,
  Level,
  RelationType,
  SchoolInfo,
  SchoolInfoUpdatePayload,
  StaffPosition,
  StudyFormat,
  TeacherEmploymentType,
} from "./types";

function createDictionaryMutations<TItem, TCreate, TUpdate>(resource: string) {
  return {
    create: async (payload: TCreate): Promise<TItem> => {
      const { data } = await apiClient.post<TItem>(
        `/dictionaries/${resource}/`,
        payload,
      );
      return data;
    },
    update: async (id: number, payload: TUpdate): Promise<TItem> => {
      const { data } = await apiClient.patch<TItem>(
        `/dictionaries/${resource}/${id}/`,
        payload,
      );
      return data;
    },
    remove: async (id: number): Promise<void> => {
      await apiClient.delete(`/dictionaries/${resource}/${id}/`);
    },
  };
}

export async function getLanguages(): Promise<Language[]> {
  const { data } = await apiClient.get<Language[]>("/dictionaries/languages/");
  return data;
}

const languageMutations = createDictionaryMutations<
  Language,
  { code: string; name: string; is_active?: boolean },
  Partial<{ code: string; name: string; is_active: boolean }>
>("languages");

export const createLanguage = languageMutations.create;
export const updateLanguage = languageMutations.update;
export const deleteLanguage = languageMutations.remove;

export async function getLevels(): Promise<Level[]> {
  const { data } = await apiClient.get<Level[]>("/dictionaries/levels/");
  return data;
}

const levelMutations = createDictionaryMutations<
  Level,
  { code: string; name: string; order?: number; is_active?: boolean },
  Partial<{ code: string; name: string; order: number; is_active: boolean }>
>("levels");

export const createLevel = levelMutations.create;
export const updateLevel = levelMutations.update;
export const deleteLevel = levelMutations.remove;

export interface ClassroomListParams {
  search?: string;
  is_active?: "true" | "false" | "all";
  under_repair?: "true" | "false";
}

export async function getClassrooms(
  params?: ClassroomListParams,
): Promise<Classroom[]> {
  const { data } = await apiClient.get<Classroom[]>(
    "/dictionaries/classrooms/",
    { params },
  );
  return data;
}

export async function getClassroomById(id: number): Promise<Classroom> {
  const { data } = await apiClient.get<Classroom>(
    `/dictionaries/classrooms/${id}/`,
  );
  return data;
}

const classroomMutations = createDictionaryMutations<
  Classroom,
  {
    name: string;
    floor?: number | null;
    area_sqm: string | number;
    capacity?: number | null;
    is_active?: boolean;
  },
  Partial<{
    name: string;
    floor: number | null;
    area_sqm: string | number;
    capacity: number | null;
    is_active: boolean;
  }>
>("classrooms");

export const createClassroom = classroomMutations.create;
export const updateClassroom = classroomMutations.update;
export const deleteClassroom = classroomMutations.remove;

export async function getClassroomEquipmentLinks(
  classroomId: number,
): Promise<ClassroomEquipmentLink[]> {
  const { data } = await apiClient.get<ClassroomEquipmentLink[]>(
    `/dictionaries/classrooms/${classroomId}/equipment/`,
  );
  return data;
}

export async function addClassroomEquipmentLink(
  classroomId: number,
  equipmentTypeId: number,
  quantity = 1,
): Promise<ClassroomEquipmentLink> {
  const { data } = await apiClient.post<ClassroomEquipmentLink>(
    `/dictionaries/classrooms/${classroomId}/equipment/`,
    { equipment_type: equipmentTypeId, quantity },
  );
  return data;
}

export async function updateClassroomEquipmentLink(
  classroomId: number,
  linkId: number,
  quantity: number,
): Promise<ClassroomEquipmentLink> {
  const { data } = await apiClient.patch<ClassroomEquipmentLink>(
    `/dictionaries/classrooms/${classroomId}/equipment/${linkId}/`,
    { quantity },
  );
  return data;
}

export async function removeClassroomEquipmentLink(
  classroomId: number,
  linkId: number,
): Promise<void> {
  await apiClient.delete(
    `/dictionaries/classrooms/${classroomId}/equipment/${linkId}/`,
  );
}

export async function getClassroomUnavailability(
  classroomId: number,
): Promise<ClassroomUnavailabilityAudit[]> {
  const { data } = await apiClient.get<ClassroomUnavailabilityAudit[]>(
    `/dictionaries/classrooms/${classroomId}/unavailability/`,
  );
  return data;
}

export async function createClassroomUnavailability(
  classroomId: number,
  payload: {
    unavailable_from: string;
    unavailable_to: string;
    description: string;
  },
): Promise<ClassroomUnavailabilityAudit> {
  const { data } = await apiClient.post<ClassroomUnavailabilityAudit>(
    `/dictionaries/classrooms/${classroomId}/unavailability/`,
    payload,
  );
  return data;
}

export async function updateClassroomUnavailability(
  classroomId: number,
  auditId: number,
  payload: Partial<{
    unavailable_from: string;
    unavailable_to: string;
    description: string;
  }>,
): Promise<ClassroomUnavailabilityAudit> {
  const { data } = await apiClient.patch<ClassroomUnavailabilityAudit>(
    `/dictionaries/classrooms/${classroomId}/unavailability/${auditId}/`,
    payload,
  );
  return data;
}

export async function deleteClassroomUnavailability(
  classroomId: number,
  auditId: number,
): Promise<void> {
  await apiClient.delete(
    `/dictionaries/classrooms/${classroomId}/unavailability/${auditId}/`,
  );
}

export async function getClassroomGroups(
  classroomId: number,
  params?: { search?: string; lifecycle_status?: string },
): Promise<ClassroomGroupItem[]> {
  const { data } = await apiClient.get<ClassroomGroupItem[]>(
    `/dictionaries/classrooms/${classroomId}/groups/`,
    { params },
  );
  return data;
}

export async function getClassroomAvailability(
  classroomId: number,
  params?: { date_from?: string; date_to?: string },
): Promise<ClassroomAvailabilityMatrix> {
  const { data } = await apiClient.get<ClassroomAvailabilityMatrix>(
    `/dictionaries/classrooms/${classroomId}/availability/`,
    { params },
  );
  return data;
}

export async function getStudyFormats(): Promise<StudyFormat[]> {
  const { data } = await apiClient.get<StudyFormat[]>(
    "/dictionaries/study-formats/",
  );
  return data;
}

export async function getContactTypes(): Promise<ContactType[]> {
  const { data } = await apiClient.get<ContactType[]>(
    "/dictionaries/contact-types/",
  );
  return data;
}

const contactTypeMutations = createDictionaryMutations<
  ContactType,
  {
    code: string;
    name: string;
    validation_type: ContactValidationType;
    is_active?: boolean;
  },
  Partial<{
    code: string;
    name: string;
    validation_type: ContactValidationType;
    is_active: boolean;
  }>
>("contact-types");

export const createContactType = contactTypeMutations.create;
export const updateContactType = contactTypeMutations.update;
export const deleteContactType = contactTypeMutations.remove;

export async function getRelationTypes(): Promise<RelationType[]> {
  const { data } = await apiClient.get<RelationType[]>(
    "/dictionaries/relation-types/",
  );
  return data;
}

export async function getAgeCategories(): Promise<AgeCategory[]> {
  const { data } = await apiClient.get<AgeCategory[]>(
    "/dictionaries/age-categories/",
  );
  return data;
}

const ageCategoryMutations = createDictionaryMutations<
  AgeCategory,
  {
    code: string;
    name: string;
    age_from: number;
    age_to: number;
    is_active?: boolean;
  },
  Partial<{
    code: string;
    name: string;
    age_from: number;
    age_to: number;
    is_active: boolean;
  }>
>("age-categories");

export const createAgeCategory = ageCategoryMutations.create;
export const updateAgeCategory = ageCategoryMutations.update;
export const deleteAgeCategory = ageCategoryMutations.remove;

export async function getClassroomEquipment(): Promise<ClassroomEquipment[]> {
  const { data } = await apiClient.get<ClassroomEquipment[]>(
    "/dictionaries/classroom-equipment/",
  );
  return data;
}

const classroomEquipmentMutations = createDictionaryMutations<
  ClassroomEquipment,
  { code: string; name: string; is_active?: boolean },
  Partial<{ code: string; name: string; is_active: boolean }>
>("classroom-equipment");

export const createClassroomEquipment = classroomEquipmentMutations.create;
export const updateClassroomEquipment = classroomEquipmentMutations.update;
export const deleteClassroomEquipment = classroomEquipmentMutations.remove;

export async function getCheckpointTypes(): Promise<CheckpointType[]> {
  const { data } = await apiClient.get<CheckpointType[]>(
    "/dictionaries/checkpoint-types/",
  );
  return data;
}

const checkpointTypeMutations = createDictionaryMutations<
  CheckpointType,
  { code: string; name: string; is_active?: boolean },
  Partial<{ code: string; name: string; is_active: boolean }>
>("checkpoint-types");

export const createCheckpointType = checkpointTypeMutations.create;
export const updateCheckpointType = checkpointTypeMutations.update;
export const deleteCheckpointType = checkpointTypeMutations.remove;

export async function getStaffPositions(): Promise<StaffPosition[]> {
  const { data } = await apiClient.get<StaffPosition[]>(
    "/dictionaries/staff-positions/",
  );
  return data;
}

const staffPositionMutations = createDictionaryMutations<
  StaffPosition,
  { code: string; name: string; is_active?: boolean },
  Partial<{ code: string; name: string; is_active: boolean }>
>("staff-positions");

export const createStaffPosition = staffPositionMutations.create;
export const updateStaffPosition = staffPositionMutations.update;
export const deleteStaffPosition = staffPositionMutations.remove;

export async function getEmploymentTypes(): Promise<TeacherEmploymentType[]> {
  const { data } = await apiClient.get<TeacherEmploymentType[]>(
    "/dictionaries/employment-types/",
  );
  return data;
}

const employmentTypeMutations = createDictionaryMutations<
  TeacherEmploymentType,
  {
    code: string;
    name: string;
    hours_per_week: number;
    is_active?: boolean;
  },
  Partial<{
    code: string;
    name: string;
    hours_per_week: number;
    is_active: boolean;
  }>
>("employment-types");

export const createEmploymentType = employmentTypeMutations.create;
export const updateEmploymentType = employmentTypeMutations.update;
export const deleteEmploymentType = employmentTypeMutations.remove;

export async function getBellSchedules(): Promise<BellSchedule[]> {
  const { data } = await apiClient.get<BellSchedule[]>(
    "/dictionaries/bell-schedules/",
  );
  return data;
}

const bellScheduleMutations = createDictionaryMutations<
  BellSchedule,
  {
    lesson_number: number;
    start_time: string;
    end_time: string;
    is_active?: boolean;
  },
  Partial<{
    lesson_number: number;
    start_time: string;
    end_time: string;
    is_active: boolean;
  }>
>("bell-schedules");

export const createBellSchedule = bellScheduleMutations.create;
export const updateBellSchedule = bellScheduleMutations.update;
export const deleteBellSchedule = bellScheduleMutations.remove;

export async function getSchoolInfo(): Promise<SchoolInfo> {
  const { data } = await apiClient.get<SchoolInfo>(
    "/dictionaries/school-info/",
  );
  return data;
}

export async function updateSchoolInfo(
  payload: SchoolInfoUpdatePayload,
): Promise<SchoolInfo> {
  const { data } = await apiClient.patch<SchoolInfo>(
    "/dictionaries/school-info/",
    payload,
  );
  return data;
}

export async function getJournalSpecialSymbols(): Promise<
  JournalSpecialSymbol[]
> {
  const { data } = await apiClient.get<JournalSpecialSymbol[]>(
    "/dictionaries/journal-special-symbols/",
  );
  return data;
}

const journalSpecialSymbolMutations = createDictionaryMutations<
  JournalSpecialSymbol,
  { symbol: string; name: string; comment?: string; is_active?: boolean },
  Partial<{ symbol: string; name: string; comment: string; is_active: boolean }>
>("journal-special-symbols");

export const createJournalSpecialSymbol = journalSpecialSymbolMutations.create;
export const updateJournalSpecialSymbol = journalSpecialSymbolMutations.update;
export const deleteJournalSpecialSymbol = journalSpecialSymbolMutations.remove;
