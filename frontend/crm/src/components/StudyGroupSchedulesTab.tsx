import * as React from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  MapPin,
  User,
} from "lucide-react";
import {
  Button,
  cancelGroupLesson,
  checkScheduleCollisions,
  DateRangePicker,
  type DateRangeValue,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  extractApiError,
  formatLessonTitle,
  getBellSchedules,
  getGroupSchedules,
  getTeachers,
  type GroupScheduleItem,
  Input,
  parseRuDateToIso,
  rescheduleGroupLesson,
  restoreGroupLesson,
  StatusBadge,
  Textarea,
  useDebouncedValue,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

type ScheduleStatusFilter = "all" | "upcoming" | "completed" | "canceled";

/**
 * Форматирует локальный объект Date в строку YYYY-MM-DD без смещения часового пояса.
 *
 * @param d Локальная дата.
 */
function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Форматирует ISO-дату в локализованную строку с кратким днём недели и датой ДД.ММ.ГГГГ.
 *
 * @param iso Дата и время в формате ISO.
 */
function formatDateRu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Форматирует временной интервал занятия в строку вида «ЧЧ:ММ–ЧЧ:ММ».
 *
 * @param startIso Дата и время начала занятия в формате ISO.
 * @param endIso Дата и время окончания занятия в формате ISO.
 */
function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "";
  const fmt = (dt: Date) =>
    dt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return `${fmt(s)}–${fmt(e)}`;
}

/**
 * Преобразует ISO-дату в строку формата ДД.ММ.ГГГГ для поля ввода даты.
 *
 * @param iso Дата и время в формате ISO.
 */
function isoToRuDateInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU");
}

export interface LessonActionTarget {
  id: number;
  lesson_number: number | null;
  topic: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  status: "planned" | "completed" | "canceled";
  bell_slot_id: number | null;
  classroom_id: number | null;
  classroom_name: string | null;
  teacher_id: number | null;
}

export interface RescheduleLessonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule: LessonActionTarget | null;
  groupId: number;
  onSuccess: () => void;
}

/**
 * Модальное окно переноса или восстановления занятия с проверкой коллизий в расписании.
 */
export function RescheduleLessonModal({
  open,
  onOpenChange,
  schedule,
  groupId,
  onSuccess,
}: RescheduleLessonModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { classrooms } = useDictionaries();

  const [dateInput, setDateInput] = React.useState("");
  const [bellSlotId, setBellSlotId] = React.useState("");
  const [classroomId, setClassroomId] = React.useState("");
  const [teacherId, setTeacherId] = React.useState("");
  const [description, setDescription] = React.useState("");

  const bellSchedulesQuery = useQuery({
    queryKey: ["dictionaries", "bell-schedules"],
    queryFn: getBellSchedules,
    enabled: open,
  });

  const teachersQuery = useQuery({
    queryKey: ["teachers", "active-for-reschedule"],
    queryFn: () => getTeachers({ status: "active", page_size: 100 }),
    enabled: open,
  });

  React.useEffect(() => {
    if (!open || !schedule) return;
    setDateInput(isoToRuDateInput(schedule.scheduled_start_at));
    setBellSlotId(schedule.bell_slot_id ? String(schedule.bell_slot_id) : "");
    setClassroomId(schedule.classroom_id ? String(schedule.classroom_id) : "");
    setTeacherId(schedule.teacher_id ? String(schedule.teacher_id) : "");
    setDescription("");
  }, [open, schedule]);

  const bellSlots = React.useMemo(
    () =>
      (bellSchedulesQuery.data ?? [])
        .filter((b) => b.is_active)
        .sort((a, b) => a.lesson_number - b.lesson_number),
    [bellSchedulesQuery.data],
  );
  const activeClassrooms = React.useMemo(
    () => (classrooms.data ?? []).filter((c) => c.is_active),
    [classrooms.data],
  );
  const teachers = React.useMemo(
    () => teachersQuery.data?.results ?? [],
    [teachersQuery.data],
  );

  const dateIso = parseRuDateToIso(dateInput) ?? "";
  const canCheck = Boolean(open && schedule && dateIso && bellSlotId);
  const checkParams = React.useMemo(
    () => ({
      scheduleId: schedule?.id ?? 0,
      date: dateIso,
      bell_slot_id: Number(bellSlotId),
      classroom_id: classroomId ? Number(classroomId) : null,
      teacher_id: teacherId ? Number(teacherId) : null,
      enabled: canCheck,
    }),
    [schedule?.id, dateIso, bellSlotId, classroomId, teacherId, canCheck],
  );
  const debouncedCheck = useDebouncedValue(checkParams, 200);

  const collisionQuery = useQuery({
    queryKey: [
      "schedule-reschedule-check",
      debouncedCheck.scheduleId,
      debouncedCheck.date,
      debouncedCheck.bell_slot_id,
      debouncedCheck.classroom_id ?? "",
      debouncedCheck.teacher_id ?? "",
    ],
    queryFn: () =>
      checkScheduleCollisions(debouncedCheck.scheduleId, {
        date: debouncedCheck.date,
        bell_slot_id: debouncedCheck.bell_slot_id,
        classroom_id: debouncedCheck.classroom_id,
        teacher_id: debouncedCheck.teacher_id,
      }),
    enabled: debouncedCheck.enabled,
  });

  const rescheduleMutation = useMutation({
    mutationFn: () =>
      rescheduleGroupLesson(schedule!.id, {
        date: dateIso,
        bell_slot_id: Number(bellSlotId),
        classroom_id: classroomId ? Number(classroomId) : null,
        teacher_id: teacherId ? Number(teacherId) : null,
        description: description.trim(),
      }),
    onSuccess: () => {
      toast.success(
        schedule?.status === "canceled"
          ? "Занятие восстановлено и перенесено."
          : "Занятие успешно перенесено.",
      );
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "schedules"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "journal"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["schedule-overview"],
      });
      onSuccess();
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось перенести занятие."));
    },
  });

  if (!schedule) return null;

  const selectedBell = bellSlots.find((b) => String(b.id) === bellSlotId);
  const selectedClassroom = activeClassrooms.find(
    (c) => String(c.id) === classroomId,
  );
  const isRestoringFromCanceled = schedule.status === "canceled";
  const hasCollisions = Boolean(collisionQuery.data?.has_collisions);
  const canSubmit = Boolean(
    canCheck &&
      checkParams === debouncedCheck &&
      !collisionQuery.isFetching &&
      !collisionQuery.isError &&
      !hasCollisions &&
      !rescheduleMutation.isPending,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[580px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>
              {isRestoringFromCanceled
                ? "Восстановление и перенос занятия"
                : "Перенос занятия"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[14px] font-semibold text-[#1a202c]">
              {formatLessonTitle(schedule.lesson_number, schedule.topic)}
            </span>
            <span className="text-[12px] text-[#718096]">
              Текущая дата: {formatDateRu(schedule.scheduled_start_at)} ·{" "}
              {formatTimeRange(
                schedule.scheduled_start_at,
                schedule.scheduled_end_at,
              )}{" "}
              · {schedule.classroom_name || "—"}
            </span>
            {dateIso && selectedBell && (
              <span className="text-[12px] font-medium text-[#2d5a4c]">
                Новая дата: {dateInput} · {selectedBell.start_time.slice(0, 5)}–
                {selectedBell.end_time.slice(0, 5)} ·{" "}
                {selectedClassroom?.name || schedule.classroom_name || "—"}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              fieldType="date"
              label="Новая дата"
              required
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
            />
            <Input
              fieldType="select"
              label="Время"
              required
              value={bellSlotId}
              onChange={(e) => setBellSlotId(e.target.value)}
              options={bellSlots.map((b) => ({
                value: String(b.id),
                label: `${b.start_time.slice(0, 5)}–${b.end_time.slice(0, 5)} (Урок ${b.lesson_number})`,
              }))}
            />
            <Input
              fieldType="select"
              label="Аудитория"
              value={classroomId}
              onChange={(e) => setClassroomId(e.target.value)}
              options={activeClassrooms.map((c) => ({
                value: String(c.id),
                label: c.name,
              }))}
            />
            <Input
              fieldType="select"
              label="Преподаватель"
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              options={teachers.map((t) => ({
                value: String(t.id),
                label:
                  t.full_name ||
                  [t.last_name, t.first_name, t.middle_name]
                    .filter(Boolean)
                    .join(" "),
              }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Причина переноса
            </label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Укажите причину переноса (опционально)..."
            />
          </div>

          {canCheck && collisionQuery.isError && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[#c0392b]/40 bg-[#fdf2f2] p-3.5 text-[13px] text-[#c0392b]">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                {extractApiError(
                  collisionQuery.error,
                  "Невозможно выбрать указанную дату и время.",
                )}
              </span>
            </div>
          )}

          {canCheck && collisionQuery.data && (
            hasCollisions ? (
              <div className="space-y-1.5 rounded-[10px] border border-[#c0392b]/40 bg-[#fdf2f2] p-3.5 text-[13px] text-[#c0392b]">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>Обнаружены коллизии в расписании</span>
                </div>
                <ul className="list-disc space-y-0.5 pl-5 text-[12px]">
                  {collisionQuery.data.collisions.map((c, idx) => (
                    <li key={idx}>
                      {c.start_time}–{c.end_time}: {c.detail}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#2d5a4c]/30 bg-[#ebf5f0] px-3.5 py-2.5 text-[13px] font-medium text-[#1e6b4d]">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>Коллизий в расписании не обнаружено — слот свободен</span>
              </div>
            )
          )}

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={rescheduleMutation.isPending}
            >
              Отмена
            </Button>
            <Button
              type="button"
              disabled={!canSubmit}
              onClick={() => rescheduleMutation.mutate()}
            >
              {rescheduleMutation.isPending
                ? "Сохранение..."
                : isRestoringFromCanceled
                  ? "Восстановить и перенести"
                  : "Перенести занятие"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface CancelLessonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule: LessonActionTarget | null;
  groupId: number;
  onSuccess: () => void;
}

/**
 * Модальное окно отмены запланированного занятия группы с указанием причины.
 */
export function CancelLessonModal({
  open,
  onOpenChange,
  schedule,
  groupId,
  onSuccess,
}: CancelLessonModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [description, setDescription] = React.useState("");

  React.useEffect(() => {
    if (open) setDescription("");
  }, [open, schedule?.id]);

  const cancelMutation = useMutation({
    mutationFn: () =>
      cancelGroupLesson(schedule!.id, { description: description.trim() }),
    onSuccess: () => {
      toast.success("Занятие отменено.");
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "schedules"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "journal"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["schedule-overview"],
      });
      onSuccess();
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось отменить занятие."));
    },
  });

  if (!schedule) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Отмена занятия</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[14px] font-semibold text-[#1a202c]">
              {formatLessonTitle(schedule.lesson_number, schedule.topic)}
            </span>
            <span className="text-[12px] text-[#718096]">
              {formatDateRu(schedule.scheduled_start_at)} ·{" "}
              {formatTimeRange(
                schedule.scheduled_start_at,
                schedule.scheduled_end_at,
              )}{" "}
              · {schedule.classroom_name || "—"}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Причина отмены
            </label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Укажите причину отмены (опционально)..."
            />
          </div>

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={cancelMutation.isPending}
            >
              Назад
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? "Отмена..." : "Подтвердить отмену"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface RestoreLessonModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule: LessonActionTarget | null;
  groupId: number;
  onSuccess: () => void;
  onSwitchToReschedule: (schedule: LessonActionTarget) => void;
}

/**
 * Модальное окно восстановления отменённого занятия в прежний слот расписания.
 */
export function RestoreLessonModal({
  open,
  onOpenChange,
  schedule,
  groupId,
  onSuccess,
  onSwitchToReschedule,
}: RestoreLessonModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [description, setDescription] = React.useState("");
  const [restoreError, setRestoreError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setDescription("");
      setRestoreError(null);
    }
  }, [open, schedule?.id]);

  const restoreMutation = useMutation({
    mutationFn: () =>
      restoreGroupLesson(schedule!.id, { description: description.trim() }),
    onSuccess: () => {
      toast.success("Занятие восстановлено в расписание.");
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "schedules"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "journal"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["schedule-overview"],
      });
      onSuccess();
      onOpenChange(false);
    },
    onError: (err) => {
      setRestoreError(
        extractApiError(
          err,
          "Не удалось восстановить занятие в прежний слот.",
        ),
      );
    },
  });

  if (!schedule) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Восстановление занятия</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[14px] font-semibold text-[#1a202c]">
              {formatLessonTitle(schedule.lesson_number, schedule.topic)}
            </span>
            <span className="text-[12px] text-[#718096]">
              Прежний слот: {formatDateRu(schedule.scheduled_start_at)} ·{" "}
              {formatTimeRange(
                schedule.scheduled_start_at,
                schedule.scheduled_end_at,
              )}{" "}
              · {schedule.classroom_name || "—"}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Комментарий к восстановлению
            </label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Укажите комментарий (опционально)..."
            />
          </div>

          {restoreError && (
            <div className="space-y-2 rounded-[10px] border border-[#c0392b]/40 bg-[#fdf2f2] p-3.5 text-[13px] text-[#c0392b]">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{restoreError}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onSwitchToReschedule(schedule);
                }}
              >
                Перенести на другую дату
              </Button>
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={restoreMutation.isPending}
            >
              Отмена
            </Button>
            <Button
              type="button"
              disabled={restoreMutation.isPending}
              onClick={() => {
                setRestoreError(null);
                restoreMutation.mutate();
              }}
            >
              {restoreMutation.isPending
                ? "Восстановление..."
                : "Восстановить в прежний слот"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface StudyGroupSchedulesTabProps {
  groupId: number;
  isArchived: boolean;
  canManage: boolean;
  onOpenInJournal: () => void;
  focusScheduleId?: number | null;
  onFocusScheduleHandled?: () => void;
}

/**
 * Вкладка расписания учебной группы с фильтрацией, деталями урока и действиями над занятиями.
 */
export function StudyGroupSchedulesTab({
  groupId,
  isArchived,
  canManage,
  onOpenInJournal,
  focusScheduleId,
  onFocusScheduleHandled,
}: StudyGroupSchedulesTabProps) {
  const [statusFilter, setStatusFilter] =
    React.useState<ScheduleStatusFilter>("all");
  const [dateRange, setDateRange] = React.useState<DateRangeValue>({
    start: null,
    end: null,
  });
  const [selectedScheduleId, setSelectedScheduleId] = React.useState<
    number | null
  >(null);
  const lessonRefs = React.useRef<Record<number, HTMLButtonElement | null>>({});
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<LessonActionTarget | null>(null);
  const [cancelTarget, setCancelTarget] =
    React.useState<LessonActionTarget | null>(null);
  const [restoreTarget, setRestoreTarget] =
    React.useState<LessonActionTarget | null>(null);

  const dateFrom = dateRange.start ? toIsoDateLocal(dateRange.start) : undefined;
  const dateTo = dateRange.end ? toIsoDateLocal(dateRange.end) : undefined;

  const schedulesQuery = useQuery({
    queryKey: ["study-group", groupId, "schedules", statusFilter, dateFrom, dateTo],
    queryFn: () =>
      getGroupSchedules(groupId, {
        status: statusFilter,
        date_from: dateFrom,
        date_to: dateTo,
      }),
    enabled: groupId > 0,
    placeholderData: keepPreviousData,
  });

  const schedules = React.useMemo(
    () => schedulesQuery.data?.results ?? [],
    [schedulesQuery.data],
  );
  const counts = schedulesQuery.data?.counts ?? {
    all: schedules.length,
    upcoming: 0,
    completed: 0,
    canceled: 0,
  };

  // При переходе к конкретному уроку сбрасываем фильтры и выбираем нужную карточку
  React.useEffect(() => {
    if (!focusScheduleId) return;
    setStatusFilter("all");
    setDateRange({ start: null, end: null });
    setSelectedScheduleId(focusScheduleId);
  }, [focusScheduleId]);

  React.useEffect(() => {
    if (!focusScheduleId || schedules.length === 0) return;
    if (!schedules.some((s) => s.id === focusScheduleId)) return;
    setSelectedScheduleId(focusScheduleId);
    lessonRefs.current[focusScheduleId]?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
    onFocusScheduleHandled?.();
  }, [schedules, focusScheduleId, onFocusScheduleHandled]);

  React.useEffect(() => {
    if (schedules.length === 0) {
      setSelectedScheduleId(null);
      return;
    }
    if (focusScheduleId && schedules.some((s) => s.id === focusScheduleId)) {
      return;
    }
    const stillExists = schedules.some((s) => s.id === selectedScheduleId);
    if (!stillExists) {
      const firstPlanned = schedules.find((s) => s.status === "planned");
      setSelectedScheduleId((firstPlanned ?? schedules[0]).id);
    }
  }, [schedules, selectedScheduleId, focusScheduleId]);

  const selectedLesson = React.useMemo(
    () => schedules.find((s) => s.id === selectedScheduleId) ?? null,
    [schedules, selectedScheduleId],
  );

  return (
    <div className="space-y-5">
      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#ebe8df] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `Все занятия (${counts.all})` },
              { id: "upcoming", label: `Предстоящие (${counts.upcoming})` },
              { id: "completed", label: `Проведённые (${counts.completed})` },
              { id: "canceled", label: `Отменённые (${counts.canceled ?? 0})` },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={
                  active
                    ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-3.5 py-1.5 text-[13px] font-medium text-white"
                    : "cursor-pointer rounded-[8px] bg-[#faf9f5] px-3.5 py-1.5 text-[13px] font-medium text-[#4a5568] hover:bg-[#f1efea]"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <DateRangePicker
          label="Период:"
          showClear
          value={dateRange}
          onChange={setDateRange}
        />
      </div>

      {schedulesQuery.isLoading ? (
        <div className="rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#718096]">
          Загрузка расписания занятий...
        </div>
      ) : schedules.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[#d9d5ca] bg-white p-8 text-center text-[14px] text-[#718096]">
          Занятия за выбранный период не найдены.
        </div>
      ) : (
        <div
          className={
            schedulesQuery.isPlaceholderData
              ? "grid grid-cols-1 gap-5 opacity-70 transition-opacity lg:grid-cols-[360px_1fr]"
              : "grid grid-cols-1 gap-5 transition-opacity lg:grid-cols-[360px_1fr]"
          }
        >
          {/* Left: Lessons list */}
          <div className="space-y-3 rounded-[12px] border border-[#ebe8df] bg-white p-4">
            <h3 className="text-[15px] font-semibold text-[#1a202c]">
              Ближайшие занятия
            </h3>
            <div className="flex max-h-[540px] flex-col gap-2.5 overflow-y-auto pr-3">
              {schedules.map((item) => {
                const isSelected = item.id === selectedScheduleId;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      lessonRefs.current[item.id] = el;
                    }}
                    type="button"
                    onClick={() => setSelectedScheduleId(item.id)}
                    className={
                      isSelected
                        ? "flex cursor-pointer flex-col gap-1.5 rounded-[10px] border border-[#2d5a4c] bg-[#ebf5f0]/40 p-3.5 text-left ring-1 ring-inset ring-[#2d5a4c]"
                        : "flex cursor-pointer flex-col gap-1.5 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5]/50 p-3.5 text-left hover:border-[#d9d5ca]"
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={
                          isSelected
                            ? "text-[13px] font-semibold text-[#2d5a4c]"
                            : "text-[13px] font-semibold text-[#1a202c]"
                        }
                      >
                        {formatLessonTitle(item.lesson_number, item.topic)}
                      </span>
                      <StatusBadge
                        status={
                          item.status === "completed"
                            ? "active"
                            : item.status === "canceled"
                              ? "archived"
                              : "open_set"
                        }
                        showLeadingIcon={false}
                        label={
                          item.status === "completed"
                            ? "Проведён"
                            : item.status === "canceled"
                              ? "Отменён"
                              : "Запланирован"
                        }
                      />
                    </div>
                    <span className="text-[12px] text-[#718096]">
                      {formatDateRu(item.scheduled_start_at)} ·{" "}
                      {formatTimeRange(
                        item.scheduled_start_at,
                        item.scheduled_end_at,
                      )}{" "}
                      · {item.classroom_name || "—"}
                    </span>
                    {item.is_order_violated && (
                      <span className="inline-flex w-fit items-center gap-1 rounded-[6px] border border-[#d69e2e]/50 bg-[#fefcbf]/60 px-2 py-0.5 text-[11px] font-medium text-[#975a16]">
                        <AlertTriangle className="size-3 shrink-0" />
                        <span>Нарушен порядок уроков</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected lesson detail */}
          {selectedLesson && (
            <div className="flex flex-col justify-between gap-5 rounded-[12px] border border-[#ebe8df] bg-white p-6">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-[18px] font-bold text-[#1a202c]">
                    {formatLessonTitle(
                      selectedLesson.lesson_number,
                      selectedLesson.topic,
                    )}
                  </h3>
                  <StatusBadge
                    status={
                      selectedLesson.status === "completed"
                        ? "active"
                        : selectedLesson.status === "canceled"
                          ? "archived"
                          : "open_set"
                    }
                    label={
                      selectedLesson.status === "completed"
                        ? "Проведён"
                        : selectedLesson.status === "canceled"
                          ? "Отменён"
                          : "Запланирован"
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[#718096]">
                      Дата и время
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1a202c]">
                      <Calendar className="size-4 text-[#718096]" />
                      {formatDateRu(selectedLesson.scheduled_start_at)} ·{" "}
                      {formatTimeRange(
                        selectedLesson.scheduled_start_at,
                        selectedLesson.scheduled_end_at,
                      )}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[#718096]">Аудитория</span>
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1a202c]">
                      <MapPin className="size-4 text-[#718096]" />
                      {selectedLesson.classroom_name || "—"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[#718096]">
                      Преподаватель
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1a202c]">
                      <User className="size-4 text-[#718096]" />
                      {selectedLesson.teacher_name || "—"}
                    </span>
                  </div>
                </div>

                {selectedLesson.is_order_violated && (
                  <div className="flex items-start gap-2.5 rounded-[10px] border border-[#d69e2e]/60 bg-[#fefcbf]/50 px-4 py-3 text-[13px] text-[#975a16]">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#b7791f]" />
                    <span>
                      <strong>Нарушен порядок уроков:</strong> после переноса
                      этот урок запланирован не в хронологическом порядке
                      учебной программы.
                    </span>
                  </div>
                )}

                <div className="space-y-3 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
                  <span className="text-[13px] font-semibold text-[#2d5a4c]">
                    План занятия и материалы
                  </span>
                  <p className="text-[13px] text-[#4a5568]">
                    {selectedLesson.description || "Описание урока отсутствует."}
                  </p>

                  {selectedLesson.links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedLesson.links.map((link) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-[6px] border border-[#ebe8df] bg-white px-2.5 py-1 text-[12px] font-medium text-[#2d5a4c] hover:underline"
                        >
                          <span>{link.title}</span>
                          <ExternalLink className="size-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  {selectedLesson.homeworks.length > 0 && (
                    <div className="space-y-1 border-t border-[#ebe8df] pt-2.5">
                      <span className="text-[12px] font-semibold text-[#4a5568]">
                        Домашнее задание:
                      </span>
                      {selectedLesson.homeworks.map((hw) => (
                        <div key={hw.id} className="text-[13px] text-[#4a5568]">
                          • {hw.title}
                          {hw.description ? ` — ${hw.description}` : ""}
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedLesson.checkpoints.length > 0 && (
                    <div className="space-y-1 border-t border-[#ebe8df] pt-2.5">
                      <span className="text-[12px] font-semibold text-[#4a5568]">
                        Контрольные точки:
                      </span>
                      {selectedLesson.checkpoints.map((cp) => (
                        <div key={cp.id} className="text-[13px] text-[#4a5568]">
                          • {cp.title}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {canManage &&
                  !isArchived &&
                  selectedLesson.status === "planned" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setRescheduleTarget(selectedLesson)}
                      >
                        Перенести занятие
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => setCancelTarget(selectedLesson)}
                      >
                        Отменить занятие
                      </Button>
                    </>
                  )}
                {canManage &&
                  !isArchived &&
                  selectedLesson.status === "canceled" && (
                    <>
                      <Button
                        type="button"
                        onClick={() => setRestoreTarget(selectedLesson)}
                      >
                        Восстановить в прежний слот
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setRescheduleTarget(selectedLesson)}
                      >
                        Перенести и восстановить
                      </Button>
                    </>
                  )}
                {selectedLesson.status !== "canceled" && (
                  <Button type="button" onClick={onOpenInJournal}>
                    Открыть в журнале
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <RescheduleLessonModal
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        schedule={rescheduleTarget}
        groupId={groupId}
        onSuccess={() => {
          void schedulesQuery.refetch();
        }}
      />

      <CancelLessonModal
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        schedule={cancelTarget}
        groupId={groupId}
        onSuccess={() => {
          void schedulesQuery.refetch();
        }}
      />

      <RestoreLessonModal
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => {
          if (!open) setRestoreTarget(null);
        }}
        schedule={restoreTarget}
        groupId={groupId}
        onSuccess={() => {
          void schedulesQuery.refetch();
        }}
        onSwitchToReschedule={(target) => setRescheduleTarget(target)}
      />
    </div>
  );
}
