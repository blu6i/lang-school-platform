import { useQuery } from "@tanstack/react-query";

import {
  getAgeCategories,
  getBellSchedules,
  getCheckpointTypes,
  getClassroomEquipment,
  getClassrooms,
  getContactTypes,
  getEmploymentTypes,
  getJournalSpecialSymbols,
  getLanguages,
  getLevels,
  getRelationTypes,
  getSchoolInfo,
  getStaffPositions,
  getStudyFormats,
} from "../../entities/dictionaries/api";

export function useLanguages() {
  return useQuery({
    queryKey: ["dictionaries", "languages"],
    queryFn: getLanguages,
    staleTime: 5 * 60 * 1000,
  });
}

export function useLevels() {
  return useQuery({
    queryKey: ["dictionaries", "levels"],
    queryFn: getLevels,
    staleTime: 5 * 60 * 1000,
  });
}

export function useClassrooms() {
  return useQuery({
    queryKey: ["dictionaries", "classrooms"],
    queryFn: () => getClassrooms(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useStudyFormats() {
  return useQuery({
    queryKey: ["dictionaries", "study-formats"],
    queryFn: getStudyFormats,
    staleTime: 5 * 60 * 1000,
  });
}

export function useContactTypes() {
  return useQuery({
    queryKey: ["dictionaries", "contact-types"],
    queryFn: getContactTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRelationTypes() {
  return useQuery({
    queryKey: ["dictionaries", "relation-types"],
    queryFn: getRelationTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useAgeCategories() {
  return useQuery({
    queryKey: ["dictionaries", "age-categories"],
    queryFn: getAgeCategories,
    staleTime: 5 * 60 * 1000,
  });
}

export function useClassroomEquipment() {
  return useQuery({
    queryKey: ["dictionaries", "classroom-equipment"],
    queryFn: getClassroomEquipment,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCheckpointTypes() {
  return useQuery({
    queryKey: ["dictionaries", "checkpoint-types"],
    queryFn: getCheckpointTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useStaffPositions() {
  return useQuery({
    queryKey: ["dictionaries", "staff-positions"],
    queryFn: getStaffPositions,
    staleTime: 5 * 60 * 1000,
  });
}

export function useEmploymentTypes() {
  return useQuery({
    queryKey: ["dictionaries", "employment-types"],
    queryFn: getEmploymentTypes,
    staleTime: 5 * 60 * 1000,
  });
}

export function useBellSchedules() {
  return useQuery({
    queryKey: ["dictionaries", "bell-schedules"],
    queryFn: getBellSchedules,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSchoolInfo() {
  return useQuery({
    queryKey: ["dictionaries", "school-info"],
    queryFn: getSchoolInfo,
    staleTime: 5 * 60 * 1000,
  });
}

export function useJournalSpecialSymbols() {
  return useQuery({
    queryKey: ["dictionaries", "journal-special-symbols"],
    queryFn: getJournalSpecialSymbols,
    staleTime: 5 * 60 * 1000,
  });
}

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
  const employmentTypes = useEmploymentTypes();
  const bellSchedules = useBellSchedules();
  const journalSpecialSymbols = useJournalSpecialSymbols();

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
    employmentTypes,
    bellSchedules,
    journalSpecialSymbols,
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
      employmentTypes.isLoading ||
      bellSchedules.isLoading ||
      journalSpecialSymbols.isLoading,
  };
}
