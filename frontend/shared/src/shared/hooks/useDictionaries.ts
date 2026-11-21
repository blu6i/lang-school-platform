import { useQuery } from "@tanstack/react-query";

import {
  getClassrooms,
  getLanguages,
  getLevels,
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

export function useDictionaries() {
  const languages = useLanguages();
  const levels = useLevels();
  const classrooms = useClassrooms();
  const studyFormats = useStudyFormats();

  return {
    languages,
    levels,
    classrooms,
    studyFormats,
    isLoading:
      languages.isLoading ||
      levels.isLoading ||
      classrooms.isLoading ||
      studyFormats.isLoading,
  };
}
