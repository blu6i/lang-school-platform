import { useQuery } from "@tanstack/react-query";

import {
  getAgeCategories,
  getBellSchedules,
  getCheckpointTypes,
  getClassroomEquipment,
  getClassrooms,
  getContactTypes,
  getLanguages,
  getLevels,
  getRelationTypes,
  getSchoolInfo,
  getStaffPositions,
  getStudyFormats,
} from "../../entities/dictionaries/api";

/** Загружает и кэширует справочник языков обучения. */
export function useLanguages() {
  return useQuery({
    queryKey: ["dictionaries", "languages"],
    queryFn: getLanguages,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник уровней владения языком. */
export function useLevels() {
  return useQuery({
    queryKey: ["dictionaries", "levels"],
    queryFn: getLevels,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник учебных аудиторий. */
export function useClassrooms() {
  return useQuery({
    queryKey: ["dictionaries", "classrooms"],
    queryFn: () => getClassrooms(),
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник форматов обучения. */
export function useStudyFormats() {
  return useQuery({
    queryKey: ["dictionaries", "study-formats"],
    queryFn: getStudyFormats,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник типов контактов. */
export function useContactTypes() {
  return useQuery({
    queryKey: ["dictionaries", "contact-types"],
    queryFn: getContactTypes,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник типов родственных связей. */
export function useRelationTypes() {
  return useQuery({
    queryKey: ["dictionaries", "relation-types"],
    queryFn: getRelationTypes,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник возрастных категорий. */
export function useAgeCategories() {
  return useQuery({
    queryKey: ["dictionaries", "age-categories"],
    queryFn: getAgeCategories,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник оборудования аудиторий. */
export function useClassroomEquipment() {
  return useQuery({
    queryKey: ["dictionaries", "classroom-equipment"],
    queryFn: getClassroomEquipment,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник типов контрольных точек. */
export function useCheckpointTypes() {
  return useQuery({
    queryKey: ["dictionaries", "checkpoint-types"],
    queryFn: getCheckpointTypes,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник должностей сотрудников. */
export function useStaffPositions() {
  return useQuery({
    queryKey: ["dictionaries", "staff-positions"],
    queryFn: getStaffPositions,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует справочник расписания звонков. */
export function useBellSchedules() {
  return useQuery({
    queryKey: ["dictionaries", "bell-schedules"],
    queryFn: getBellSchedules,
    staleTime: 5 * 60 * 1000,
  });
}

/** Загружает и кэширует общие сведения о языковой школе. */
export function useSchoolInfo() {
  return useQuery({
    queryKey: ["dictionaries", "school-info"],
    queryFn: getSchoolInfo,
    staleTime: 5 * 60 * 1000,
  });
}

/** Агрегирует запросы основных справочников и общий флаг их загрузки. */
export function useDictionaries() {
  const languages = useLanguages();
  const levels = useLevels();
  const classrooms = useClassrooms();
  const studyFormats = useStudyFormats();
  const contactTypes = useContactTypes();
  const relationTypes = useRelationTypes();
  const ageCategories = useAgeCategories();
  const classroomEquipment = useClassroomEquipment();
  const checkpointTypes = useCheckpointTypes();
  const staffPositions = useStaffPositions();
  const bellSchedules = useBellSchedules();

  return {
    languages,
    levels,
    classrooms,
    studyFormats,
    contactTypes,
    relationTypes,
    ageCategories,
    classroomEquipment,
    checkpointTypes,
    staffPositions,
    bellSchedules,
    isLoading:
      languages.isLoading ||
      levels.isLoading ||
      classrooms.isLoading ||
      studyFormats.isLoading ||
      contactTypes.isLoading ||
      relationTypes.isLoading ||
      ageCategories.isLoading ||
      classroomEquipment.isLoading ||
      checkpointTypes.isLoading ||
      staffPositions.isLoading ||
      bellSchedules.isLoading,
  };
}
