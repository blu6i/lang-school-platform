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
  Language,
  Level,
  RelationType,
  SchoolInfo,
  SchoolInfoUpdatePayload,
  StaffPosition,
  StudyFormat,
} from "./types";

/**
 * Создаёт стандартный набор CRUD-мутаций (create, update, remove) для ресурса справочника.
 *
 * @param resource Имя сегмента URL ресурса в `/dictionaries/<resource>/`.
 */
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

/** Возвращает список языков обучения из справочника. */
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

/** Возвращает список уровней владения языком из справочника. */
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

/**
 * Возвращает список учебных аудиторий с поддержкой поиска и фильтрации.
 *
 * @param params Необязательные параметры фильтрации аудиторий.
 */
export async function getClassrooms(
  params?: ClassroomListParams,
): Promise<Classroom[]> {
  const { data } = await apiClient.get<Classroom[]>(
    "/dictionaries/classrooms/",
    { params },
  );
  return data;
}

/**
 * Возвращает данные учебной аудитории по её идентификатору.
 *
 * @param id Идентификатор аудитории.
 */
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

/**
 * Возвращает список привязанного к аудитории оборудования.
 *
 * @param classroomId Идентификатор аудитории.
 */
export async function getClassroomEquipmentLinks(
  classroomId: number,
): Promise<ClassroomEquipmentLink[]> {
  const { data } = await apiClient.get<ClassroomEquipmentLink[]>(
    `/dictionaries/classrooms/${classroomId}/equipment/`,
  );
  return data;
}

/**
 * Привязывает тип оборудования к аудитории с указанным количеством.
 *
 * @param classroomId Идентификатор аудитории.
 * @param equipmentTypeId Идентификатор типа оборудования из справочника.
 * @param quantity Количество единиц оборудования (по умолчанию 1).
 */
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

/**
 * Обновляет количество оборудования в существующей привязке аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 * @param linkId Идентификатор привязки оборудования.
 * @param quantity Новое количество единиц оборудования.
 */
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

/**
 * Удаляет привязку оборудования от аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 * @param linkId Идентификатор привязки оборудования.
 */
export async function removeClassroomEquipmentLink(
  classroomId: number,
  linkId: number,
): Promise<void> {
  await apiClient.delete(
    `/dictionaries/classrooms/${classroomId}/equipment/${linkId}/`,
  );
}

/**
 * Возвращает историю и активные периоды недоступности аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 */
export async function getClassroomUnavailability(
  classroomId: number,
): Promise<ClassroomUnavailabilityAudit[]> {
  const { data } = await apiClient.get<ClassroomUnavailabilityAudit[]>(
    `/dictionaries/classrooms/${classroomId}/unavailability/`,
  );
  return data;
}

/**
 * Создаёт запись о периоде недоступности (ремонте) аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 * @param payload Даты начала/окончания и причина недоступности.
 */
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

/**
 * Частично обновляет запись о периоде недоступности аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 * @param auditId Идентификатор записи недоступности.
 * @param payload Обновляемые поля периода недоступности.
 */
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

/**
 * Удаляет запись о периоде недоступности аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 * @param auditId Идентификатор записи недоступности.
 */
export async function deleteClassroomUnavailability(
  classroomId: number,
  auditId: number,
): Promise<void> {
  await apiClient.delete(
    `/dictionaries/classrooms/${classroomId}/unavailability/${auditId}/`,
  );
}

/**
 * Возвращает список учебных групп, занимающихся в указанной аудитории.
 *
 * @param classroomId Идентификатор аудитории.
 * @param params Необязательные параметры поиска и фильтрации по статусу группы.
 */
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

/**
 * Возвращает матрицу занятости и доступности аудитории за период.
 *
 * @param classroomId Идентификатор аудитории.
 * @param params Необязательный диапазон дат (`date_from`, `date_to`).
 */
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

/** Возвращает список форматов обучения из справочника. */
export async function getStudyFormats(): Promise<StudyFormat[]> {
  const { data } = await apiClient.get<StudyFormat[]>(
    "/dictionaries/study-formats/",
  );
  return data;
}

/** Возвращает список типов контактов из справочника. */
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

/** Возвращает список типов родственных/представительских связей. */
export async function getRelationTypes(): Promise<RelationType[]> {
  const { data } = await apiClient.get<RelationType[]>(
    "/dictionaries/relation-types/",
  );
  return data;
}

/** Возвращает список возрастных категорий учеников из справочника. */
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

/** Возвращает справочник типов оборудования для аудиторий. */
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

/** Возвращает справочник типов контрольных точек обучения. */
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

/** Возвращает справочник должностей сотрудников школы. */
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

/** Возвращает список слотов расписания звонков. */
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

/** Возвращает общие сведения о языковой школе. */
export async function getSchoolInfo(): Promise<SchoolInfo> {
  const { data } = await apiClient.get<SchoolInfo>(
    "/dictionaries/school-info/",
  );
  return data;
}

/**
 * Частично обновляет общие сведения о языковой школе.
 *
 * @param payload Обновляемые реквизиты и контактные данные школы.
 */
export async function updateSchoolInfo(
  payload: SchoolInfoUpdatePayload,
): Promise<SchoolInfo> {
  const { data } = await apiClient.patch<SchoolInfo>(
    "/dictionaries/school-info/",
    payload,
  );
  return data;
}
