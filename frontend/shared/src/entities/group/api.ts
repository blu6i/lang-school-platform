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

/** Возвращает краткий список всех учебных групп. */
export async function getGroups(): Promise<Group[]> {
  const { data } = await apiClient.get<Group[]>("/education/groups/");
  return data;
}

/**
 * Возвращает список учебных групп с пагинацией, поиском и фильтрами.
 *
 * @param params Необязательные параметры фильтрации и пагинации списка групп.
 */
export async function getStudyGroups(
  params?: StudyGroupListParams,
): Promise<StudyGroupListResponse> {
  const { data } = await apiClient.get<StudyGroupListResponse>(
    "/education/groups/",
    { params },
  );
  return data;
}

/**
 * Возвращает краткие данные учебной группы по её идентификатору.
 *
 * @param id Идентификатор учебной группы.
 */
export async function getGroupById(id: number): Promise<Group> {
  const { data } = await apiClient.get<Group>(`/education/groups/${id}/`);
  return data;
}

/**
 * Возвращает детальную карточку учебной группы по её идентификатору.
 *
 * @param id Идентификатор учебной группы.
 */
export async function getStudyGroupDetail(id: number): Promise<StudyGroupDetail> {
  const { data } = await apiClient.get<StudyGroupDetail>(
    `/education/groups/${id}/`,
  );
  return data;
}

/**
 * Генерирует следующий доступный код учебной группы для выбранного учебного плана.
 *
 * @param studyPlanId Идентификатор учебного плана.
 */
export async function getNextStudyGroupCode(
  studyPlanId: number,
): Promise<NextGroupCodeResponse> {
  const { data } = await apiClient.get<NextGroupCodeResponse>(
    "/education/groups/next-code/",
    { params: { study_plan: studyPlanId } },
  );
  return data;
}

/**
 * Проверяет конфликты расписания перед созданием учебной группы.
 *
 * @param payload Параметры планируемого расписания и ресурсов группы.
 */
export async function checkStudyGroupCollisions(
  payload: StudyGroupCollisionCheckPayload,
): Promise<StudyGroupCollisionCheckResponse> {
  const { data } = await apiClient.post<StudyGroupCollisionCheckResponse>(
    "/education/groups/check-collisions/",
    payload,
  );
  return data;
}

/**
 * Возвращает занятые слоты преподавателя и аудитории для подбора расписания группы.
 *
 * @param payload Параметры расчёта занятых слотов.
 */
export async function getStudyGroupOccupiedSlots(
  payload: StudyGroupOccupiedSlotsPayload,
): Promise<StudyGroupOccupiedSlotsResponse> {
  const { data } = await apiClient.post<StudyGroupOccupiedSlotsResponse>(
    "/education/groups/occupied-slots/",
    payload,
  );
  return data;
}

/**
 * Создаёт новую учебную группу и генерирует её расписание.
 *
 * @param payload Данные для создания учебной группы.
 */
export async function createStudyGroup(
  payload: CreateStudyGroupPayload,
): Promise<StudyGroupDetail> {
  const { data } = await apiClient.post<StudyGroupDetail>(
    "/education/groups/",
    payload,
  );
  return data;
}

/**
 * Переводит учебную группу в архивный статус.
 *
 * @param id Идентификатор учебной группы.
 */
export async function archiveStudyGroup(id: number): Promise<StudyGroupDetail> {
  const { data } = await apiClient.post<StudyGroupDetail>(
    `/education/groups/${id}/archive/`,
    {},
  );
  return data;
}

/**
 * Открывает набор учеников в учебную группу (доступно администратору).
 *
 * @param id Идентификатор учебной группы.
 */
export async function openStudyGroupEnrollment(
  id: number,
): Promise<StudyGroupDetail> {
  const { data } = await apiClient.post<StudyGroupDetail>(
    `/education/groups/${id}/open-enrollment/`,
    {},
  );
  return data;
}

/**
 * Закрывает набор учеников в учебную группу (доступно администратору).
 *
 * @param id Идентификатор учебной группы.
 */
export async function closeStudyGroupEnrollment(
  id: number,
): Promise<StudyGroupDetail> {
  const { data } = await apiClient.post<StudyGroupDetail>(
    `/education/groups/${id}/close-enrollment/`,
    {},
  );
  return data;
}

/**
 * Возвращает список участников учебной группы.
 *
 * @param groupId Идентификатор учебной группы.
 * @param params Необязательные параметры поиска участников.
 */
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

/**
 * Возвращает список клиентов, подходящих для добавления в учебную группу.
 *
 * @param groupId Идентификатор учебной группы.
 * @param params Необязательные параметры поиска клиентов.
 */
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

/**
 * Зачисляет клиента в состав учебной группы.
 *
 * @param groupId Идентификатор учебной группы.
 * @param clientId Идентификатор клиента.
 */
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

/**
 * Исключает участника из состава учебной группы с указанием причины.
 *
 * @param groupId Идентификатор учебной группы.
 * @param memberId Идентификатор записи участника группы.
 * @param reason Причина исключения участника (по умолчанию пустая строка).
 */
export async function removeGroupMember(
  groupId: number,
  memberId: number,
  reason = "",
): Promise<void> {
  await apiClient.delete(`/education/groups/${groupId}/members/${memberId}/`, {
    data: { reason },
  });
}

/**
 * Возвращает расписание занятий учебной группы с учётом фильтров.
 *
 * @param groupId Идентификатор учебной группы.
 * @param params Необязательные фильтры по статусу и диапазону дат.
 */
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

/**
 * Проверяет наличие коллизий при переносе конкретного занятия в расписании.
 *
 * @param scheduleId Идентификатор занятия в расписании.
 * @param payload Новые дата, слот, преподаватель или аудитория для проверки.
 */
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

/**
 * Переносит занятие учебной группы на новое время, дату или аудиторию.
 *
 * @param scheduleId Идентификатор занятия в расписании.
 * @param payload Параметры переноса занятия.
 */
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

/**
 * Отменяет запланированное занятие учебной группы.
 *
 * @param scheduleId Идентификатор занятия в расписании.
 * @param payload Необязательный комментарий с причиной отмены.
 */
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

/**
 * Восстанавливает ранее отменённое занятие учебной группы.
 *
 * @param scheduleId Идентификатор занятия в расписании.
 * @param payload Необязательный комментарий с причиной восстановления.
 */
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

/**
 * Возвращает журнал посещаемости и оценок учебной группы.
 *
 * @param groupId Идентификатор учебной группы.
 * @param params Необязательные параметры поиска и диапазона дат журнала.
 */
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

/**
 * Выставляет или изменяет оценку/отметку посещаемости в журнале группы.
 *
 * @param groupId Идентификатор учебной группы.
 * @param payload Данные выставляемой оценки или отметки.
 */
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

/**
 * Сохраняет комментарий преподавателя к ячейке журнала учебной группы.
 *
 * @param groupId Идентификатор учебной группы.
 * @param payload Идентификаторы занятия/ученика и текст комментария.
 */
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

/**
 * Возвращает сводный календарь занятий по дням выбранного месяца.
 *
 * @param month Месяц в формате `YYYY-MM`.
 */
export async function getScheduleCalendar(
  month: string,
): Promise<ScheduleCalendarResponse> {
  const { data } = await apiClient.get<ScheduleCalendarResponse>(
    "/education/schedule/calendar/",
    { params: { month } },
  );
  return data;
}

/**
 * Возвращает список занятий расписания на конкретную дату с фильтрами.
 *
 * @param params Дата и необязательные фильтры по статусу, поиску, преподавателю, аудитории и языку.
 */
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

/**
 * Возвращает матрицу загрузки преподавателей и аудиторий на выбранную дату.
 *
 * @param date Дата в формате `YYYY-MM-DD`.
 */
export async function getScheduleOccupancy(
  date: string,
): Promise<ScheduleOccupancyResponse> {
  const { data } = await apiClient.get<ScheduleOccupancyResponse>(
    "/education/schedule/occupancy/",
    { params: { date } },
  );
  return data;
}

/**
 * Возвращает сводку обучения, посещаемости и запланированных пропусков клиента.
 *
 * @param clientId Идентификатор клиента.
 * @param params Необязательный диапазон дат (`date_from`, `date_to`).
 */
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

/**
 * Возвращает постраничный список занятий клиента с фильтрацией по посещаемости и группе.
 *
 * @param clientId Идентификатор клиента.
 * @param params Необязательные параметры фильтрации и пагинации занятий.
 */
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

/**
 * Создаёт запись о запланированном пропуске занятий клиентом.
 *
 * @param clientId Идентификатор клиента.
 * @param payload Период отсутствия, список групп и необязательный комментарий.
 */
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

/**
 * Отзывает ранее оформленный запланированный пропуск клиента.
 *
 * @param absenceId Идентификатор запланированного пропуска.
 * @param payload Причина отзыва и необязательный комментарий.
 */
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
