import { apiClient } from "../../shared/api/axios";
import type {
  ClientLearningLessonsResponse,
  ClientLearningOverviewResponse,
  ClientPlannedAbsenceItem,
  CreateStudyGroupPayload,
  EligibleClientsResponse,
  Group,
  GroupJournalResponse,
  GroupMemberItem,
  GroupMembersResponse,
  GroupScheduleItem,
  GroupSchedulesResponse,
  NextGroupCodeResponse,
  ScheduleCalendarResponse,
  ScheduleDayLessonsResponse,
  ScheduleOccupancyResponse,
  ScheduleRescheduleCheckPayload,
  ScheduleReschedulePayload,
  SetJournalCommentPayload,
  SetJournalGradePayload,
  StudyGroupCollisionCheckPayload,
  StudyGroupCollisionCheckResponse,
  StudyGroupDetail,
  StudyGroupListParams,
  StudyGroupListResponse,
  StudyGroupOccupiedSlotsPayload,
  StudyGroupOccupiedSlotsResponse,
} from "./types";

export async function getGroups(): Promise<Group[]> {
  const { data } = await apiClient.get<Group[]>("/education/groups/");
  return data;
}

export async function getStudyGroups(
  params?: StudyGroupListParams,
): Promise<StudyGroupListResponse> {
  const { data } = await apiClient.get<StudyGroupListResponse>(
    "/education/groups/",
    { params },
  );
  return data;
}

export async function getGroupById(id: number): Promise<Group> {
  const { data } = await apiClient.get<Group>(`/education/groups/${id}/`);
  return data;
}

export async function getStudyGroupDetail(id: number): Promise<StudyGroupDetail> {
  const { data } = await apiClient.get<StudyGroupDetail>(
    `/education/groups/${id}/`,
  );
  return data;
}

export async function getNextStudyGroupCode(
  studyPlanId: number,
): Promise<NextGroupCodeResponse> {
  const { data } = await apiClient.get<NextGroupCodeResponse>(
    "/education/groups/next-code/",
    { params: { study_plan: studyPlanId } },
  );
  return data;
}

export async function checkStudyGroupCollisions(
  payload: StudyGroupCollisionCheckPayload,
): Promise<StudyGroupCollisionCheckResponse> {
  const { data } = await apiClient.post<StudyGroupCollisionCheckResponse>(
    "/education/groups/check-collisions/",
    payload,
  );
  return data;
}

export async function getStudyGroupOccupiedSlots(
  payload: StudyGroupOccupiedSlotsPayload,
): Promise<StudyGroupOccupiedSlotsResponse> {
  const { data } = await apiClient.post<StudyGroupOccupiedSlotsResponse>(
    "/education/groups/occupied-slots/",
    payload,
  );
  return data;
}

export async function createStudyGroup(
  payload: CreateStudyGroupPayload,
): Promise<StudyGroupDetail> {
  const { data } = await apiClient.post<StudyGroupDetail>(
    "/education/groups/",
    payload,
  );
  return data;
}

export async function archiveStudyGroup(id: number): Promise<StudyGroupDetail> {
  const { data } = await apiClient.post<StudyGroupDetail>(
    `/education/groups/${id}/archive/`,
    {},
  );
  return data;
}

export async function getGroupMembers(
  groupId: number,
  params?: { search?: string },
): Promise<GroupMembersResponse> {
  const { data } = await apiClient.get<GroupMembersResponse>(
    `/education/groups/${groupId}/members/`,
    { params },
  );
  return data;
}

export async function getEligibleGroupClients(
  groupId: number,
  params?: { search?: string },
): Promise<EligibleClientsResponse> {
  const { data } = await apiClient.get<EligibleClientsResponse>(
    `/education/groups/${groupId}/eligible-clients/`,
    { params },
  );
  return data;
}

export async function addGroupMember(
  groupId: number,
  clientId: number,
): Promise<GroupMemberItem> {
  const { data } = await apiClient.post<GroupMemberItem>(
    `/education/groups/${groupId}/members/`,
    { client_id: clientId },
  );
  return data;
}

export async function removeGroupMember(
  groupId: number,
  memberId: number,
  reason = "",
): Promise<void> {
  await apiClient.delete(`/education/groups/${groupId}/members/${memberId}/`, {
    data: { reason },
  });
}

export async function getGroupSchedules(
  groupId: number,
  params?: { status?: string; date_from?: string; date_to?: string },
): Promise<GroupSchedulesResponse> {
  const { data } = await apiClient.get<GroupSchedulesResponse>(
    `/education/groups/${groupId}/schedules/`,
    { params },
  );
  return data;
}

export async function checkScheduleCollisions(
  scheduleId: number,
  payload: ScheduleRescheduleCheckPayload,
): Promise<{ has_collisions: boolean; collisions: StudyGroupCollisionCheckResponse["collisions"] }> {
  const { data } = await apiClient.post<{
    has_collisions: boolean;
    collisions: StudyGroupCollisionCheckResponse["collisions"];
  }>(`/education/schedules/${scheduleId}/check-collisions/`, payload);
  return data;
}

export async function rescheduleGroupLesson(
  scheduleId: number,
  payload: ScheduleReschedulePayload,
): Promise<GroupScheduleItem> {
  const { data } = await apiClient.post<GroupScheduleItem>(
    `/education/schedules/${scheduleId}/reschedule/`,
    payload,
  );
  return data;
}

export async function cancelGroupLesson(
  scheduleId: number,
  payload: { description?: string } = {},
): Promise<GroupScheduleItem> {
  const { data } = await apiClient.post<GroupScheduleItem>(
    `/education/schedules/${scheduleId}/cancel/`,
    payload,
  );
  return data;
}

export async function restoreGroupLesson(
  scheduleId: number,
  payload: { description?: string } = {},
): Promise<GroupScheduleItem> {
  const { data } = await apiClient.post<GroupScheduleItem>(
    `/education/schedules/${scheduleId}/restore/`,
    payload,
  );
  return data;
}

export async function getGroupJournal(
  groupId: number,
  params?: { search?: string; date_from?: string; date_to?: string },
): Promise<GroupJournalResponse> {
  const { data } = await apiClient.get<GroupJournalResponse>(
    `/education/groups/${groupId}/journal/`,
    { params },
  );
  return data;
}

export async function setGroupJournalGrade(
  groupId: number,
  payload: SetJournalGradePayload,
): Promise<{ target_type: string; target_id?: number; value: string | null; action: string }> {
  const { data } = await apiClient.post<{
    target_type: string;
    target_id?: number;
    value: string | null;
    action: string;
  }>(`/education/groups/${groupId}/journal/grade/`, payload);
  return data;
}

export async function setGroupJournalComment(
  groupId: number,
  payload: SetJournalCommentPayload,
): Promise<{ schedule_id: number; client_id: number; comment: string }> {
  const { data } = await apiClient.post<{
    schedule_id: number;
    client_id: number;
    comment: string;
  }>(`/education/groups/${groupId}/journal/comment/`, payload);
  return data;
}

export async function getScheduleCalendar(
  month: string,
): Promise<ScheduleCalendarResponse> {
  const { data } = await apiClient.get<ScheduleCalendarResponse>(
    "/education/schedule/calendar/",
    { params: { month } },
  );
  return data;
}

export async function getScheduleDayLessons(params: {
  date: string;
  status?: string;
  search?: string;
  teacher?: number;
  classroom?: number;
  language?: number;
}): Promise<ScheduleDayLessonsResponse> {
  const { data } = await apiClient.get<ScheduleDayLessonsResponse>(
    "/education/schedule/day/",
    { params },
  );
  return data;
}

export async function getScheduleOccupancy(
  date: string,
): Promise<ScheduleOccupancyResponse> {
  const { data } = await apiClient.get<ScheduleOccupancyResponse>(
    "/education/schedule/occupancy/",
    { params: { date } },
  );
  return data;
}

export async function getClientLearningOverview(
  clientId: number,
  params?: { date_from?: string; date_to?: string },
): Promise<ClientLearningOverviewResponse> {
  const { data } = await apiClient.get<ClientLearningOverviewResponse>(
    `/education/clients/${clientId}/learning/`,
    { params },
  );
  return data;
}

export async function getClientLearningLessons(
  clientId: number,
  params?: {
    category?: "all" | "present" | "absent_excused" | "absent_unexcused";
    group?: number;
    date_from?: string;
    date_to?: string;
    page?: number;
    page_size?: number;
  },
): Promise<ClientLearningLessonsResponse> {
  const { data } = await apiClient.get<ClientLearningLessonsResponse>(
    `/education/clients/${clientId}/learning/lessons/`,
    { params },
  );
  return data;
}

export async function createClientPlannedAbsence(
  clientId: number,
  payload: {
    absent_from: string;
    absent_to: string;
    group_ids: number[];
    description?: string;
  },
): Promise<ClientPlannedAbsenceItem> {
  const { data } = await apiClient.post<ClientPlannedAbsenceItem>(
    `/education/clients/${clientId}/absences/`,
    payload,
  );
  return data;
}

export async function revokeClientPlannedAbsence(
  absenceId: number,
  payload: {
    reason_type: "mistake" | "early_return";
    comment?: string;
  },
): Promise<ClientPlannedAbsenceItem> {
  const { data } = await apiClient.post<ClientPlannedAbsenceItem>(
    `/education/absences/${absenceId}/revoke/`,
    payload,
  );
  return data;
}
