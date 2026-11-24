import { apiClient } from "../../shared/api/axios";
import type {
  Classroom,
  ContactType,
  Language,
  Level,
  RelationType,
  StudyFormat,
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

export async function getClassrooms(): Promise<Classroom[]> {
  const { data } = await apiClient.get<Classroom[]>(
    "/dictionaries/classrooms/",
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

export async function getRelationTypes(): Promise<RelationType[]> {
  const { data } = await apiClient.get<RelationType[]>(
    "/dictionaries/relation-types/",
  );
  return data;
}
