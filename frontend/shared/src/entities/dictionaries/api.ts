import { apiClient } from "../../shared/api/axios";
import type {
  Classroom,
  ContactType,
  Language,
  Level,
  RelationType,
  StudyFormat,
} from "./types";

export async function getLanguages(): Promise<Language[]> {
  const { data } = await apiClient.get<Language[]>("/dictionaries/languages/");
  return data;
}

export async function getLevels(): Promise<Level[]> {
  const { data } = await apiClient.get<Level[]>("/dictionaries/levels/");
  return data;
}

export async function getClassrooms(): Promise<Classroom[]> {
  const { data } = await apiClient.get<Classroom[]>("/dictionaries/classrooms/");
  return data;
}

export async function getStudyFormats(): Promise<StudyFormat[]> {
  const { data } = await apiClient.get<StudyFormat[]>("/dictionaries/study-formats/");
  return data;
}

export async function getContactTypes(): Promise<ContactType[]> {
  const { data } = await apiClient.get<ContactType[]>("/dictionaries/contact-types/");
  return data;
}

export async function getRelationTypes(): Promise<RelationType[]> {
  const { data } = await apiClient.get<RelationType[]>("/dictionaries/relation-types/");
  return data;
}
