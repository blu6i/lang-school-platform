import { useQuery } from "@tanstack/react-query";

import {
  getClassrooms,
  getContactTypes,
  getLanguages,
  getLevels,
  getRelationTypes,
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
    queryFn: getClassrooms,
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

export function useDictionaries() {
  const languages = useLanguages();
  const levels = useLevels();
  const classrooms = useClassrooms();
  const studyFormats = useStudyFormats();
  const contactTypes = useContactTypes();
  const relationTypes = useRelationTypes();

  return {
    languages,
    levels,
    classrooms,
    studyFormats,
    contactTypes,
    relationTypes,
    isLoading:
      languages.isLoading ||
      levels.isLoading ||
      classrooms.isLoading ||
      studyFormats.isLoading ||
      contactTypes.isLoading ||
      relationTypes.isLoading,
  };
}
