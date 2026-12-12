import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2 } from "lucide-react";
import {
  Button,
  DateRangePicker,
  type DateRangeValue,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  extractApiError,
  getGroupJournal,
  Input,
  type JournalStudentRow,
  PersonShortName,
  setGroupJournalComment,
  setGroupJournalGrade,
  Textarea,
  toIsoDateLocal,
  useToast,
} from "@lang-school/shared";

type JournalSubTab = "grades" | "comments";

/**
 * Форматирует ISO-дату в краткую строку вида ДД.ММ.
 *
 * @param iso Дата в формате ISO.
 */
function formatShortDayMonth(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
}

interface GradeTarget {
  scheduleId: number;
  lessonNumber: number | null;
  studentId: number;
  studentName: string;
  targetType: "lesson" | "homework" | "checkpoint";
  targetId?: number;
  targetLabel: string;
  currentValue: string | null;
}

interface GradePickerModalProps {
  target: GradeTarget | null;
  onClose: () => void;
  loading?: boolean;
  onSave: (value: string | null) => void;
}

/**
 * Модальное окно быстрого выбора, замены или очистки оценки и посещаемости в журнале.
 */
function GradePickerModal({
  target,
  onClose,
  loading = false,
  onSave,
}: GradePickerModalProps) {
  const [pendingAction, setPendingAction] = React.useState<{
    type: "update" | "delete";
    value: string | null;
  } | null>(null);

  React.useEffect(() => {
    setPendingAction(null);
  }, [target]);

  if (!target) return null;

  const isLesson = target.targetType === "lesson";
  const options = isLesson
    ? ["Н", "У", "2", "3", "4", "5"]
    : ["2", "3", "4", "5"];

  const handleOptionClick = (val: string | null) => {
    if (val === target.currentValue) {
      onClose();
      return;
    }
    // Если уже есть оценка, запрашиваем подтверждение замены/удаления (макет 473:11507)
    if (target.currentValue !== null) {
      setPendingAction({
        type: val === null ? "delete" : "update",
        value: val,
      });
      return;
    }
    if (val === null) {
      onClose();
      return;
    }
    onSave(val);
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[420px]">
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Выбор оценки ({target.targetLabel})</DialogTitle>
            <DialogDescription>
              {target.studentName} · Урок № {target.lessonNumber ?? "—"}
            </DialogDescription>
          </DialogHeader>

          {pendingAction ? (
            <div className="space-y-4 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
              <div className="space-y-1">
                <p className="text-[14px] font-semibold text-[#1a202c]">
                  {pendingAction.type === "delete"
                    ? "Удалить оценку?"
                    : "Обновить оценку?"}
                </p>
                <p className="text-[13px] text-[#718096]">
                  {pendingAction.type === "delete" ? (
                    `Старое значение «${target.currentValue}» будет очищено.`
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[14px]">
                      <span className="font-bold text-[#c0392b]">
                        {target.currentValue}
                      </span>
                      <span className="text-[#718096]">→</span>
                      <span className="font-bold text-[#1e6b4d]">
                        {pendingAction.value}
                      </span>
                    </span>
                  )}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loading}
                  onClick={() => setPendingAction(null)}
                >
                  Отмена
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={loading}
                  onClick={() => onSave(pendingAction.value)}
                >
                  {loading ? "Сохранение..." : "Подтвердить"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[12px] text-[#718096]">
                {isLesson
                  ? "Быстрый выбор (РЗ): Н, У, 2–5 или очистка"
                  : "Быстрый выбор (ДЗ / КТ): 2–5 или очистка"}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {options.map((opt) => {
                  const selected = target.currentValue === opt;
                  const isAbsent = opt === "Н";
                  const isExcused = opt === "У";
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={loading}
                      onClick={() => handleOptionClick(opt)}
                      className={
                        selected
                          ? "flex size-10 cursor-pointer items-center justify-center rounded-[8px] border-2 border-[#2d5a4c] bg-[#ebf5f0] text-[14px] font-bold text-[#1e6b4d]"
                          : isAbsent
                            ? "flex size-10 cursor-pointer items-center justify-center rounded-[8px] border border-[#e53e3e]/30 bg-[#fdf0ed] text-[14px] font-semibold text-[#c0392b] hover:border-[#c0392b]"
                            : isExcused
                              ? "flex size-10 cursor-pointer items-center justify-center rounded-[8px] border border-[#ebe8df] bg-[#f3f4f6] text-[14px] font-semibold text-[#4b5563] hover:border-[#4b5563]"
                              : "flex size-10 cursor-pointer items-center justify-center rounded-[8px] border border-[#ebe8df] bg-white text-[14px] font-semibold text-[#1a202c] hover:border-[#2d5a4c]"
                      }
                    >
                      {opt}
                    </button>
                  );
                })}
                {target.currentValue !== null && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleOptionClick(null)}
                    title="Очистить оценку"
                    className="flex size-10 cursor-pointer items-center justify-center rounded-[8px] border border-[#e53e3e]/30 bg-[#fdf0ed] text-[#c0392b] hover:border-[#c0392b]"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface CommentTarget {
  scheduleId: number;
  lessonNumber: number | null;
  clientId: number;
  studentName: string;
  comment: string;
}

export interface StudyGroupJournalTabProps {
  groupId: number;
  initialSearch?: string;
  onInitialSearchApplied?: () => void;
  focusScheduleId?: number | null;
}

/**
 * Вкладка электронного журнала учебной группы с оценками и комментариями по занятиям.
 */
export function StudyGroupJournalTab({
  groupId,
  initialSearch,
  onInitialSearchApplied,
  focusScheduleId = null,
}: StudyGroupJournalTabProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [subTab, setSubTab] = React.useState<JournalSubTab>("grades");
  const [search, setSearch] = React.useState(initialSearch ?? "");
  const focusedHeaderRef = React.useRef<HTMLTableCellElement | null>(null);
  const [dateRange, setDateRange] = React.useState<DateRangeValue>({
    start: null,
    end: null,
  });
  const [gradeTarget, setGradeTarget] = React.useState<GradeTarget | null>(
    null,
  );
  const [commentTarget, setCommentTarget] = React.useState<CommentTarget | null>(
    null,
  );
  const [commentDraft, setCommentDraft] = React.useState("");
  const [hoveredCell, setHoveredCell] = React.useState<{
    clientId: number;
    scheduleId: number;
    subColKey?: string;
  } | null>(null);

  const dateFrom = dateRange.start ? toIsoDateLocal(dateRange.start) : undefined;
  const dateTo = dateRange.end ? toIsoDateLocal(dateRange.end) : undefined;

  const journalQuery = useQuery({
    queryKey: ["study-group", groupId, "journal", search.trim(), dateFrom, dateTo],
    queryFn: () =>
      getGroupJournal(groupId, {
        search: search.trim() || undefined,
        date_from: dateFrom,
        date_to: dateTo,
      }),
    enabled: groupId > 0,
  });

  const saveGradeMutation = useMutation({
    mutationFn: ({
      target,
      value,
    }: {
      target: GradeTarget;
      value: string | null;
    }) =>
      setGroupJournalGrade(groupId, {
        schedule_id: target.scheduleId,
        client_id: target.studentId,
        target_type: target.targetType,
        target_id: target.targetId ?? null,
        value,
      }),
    onSuccess: () => {
      setGradeTarget(null);
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "journal"],
      });
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось сохранить оценку."));
    },
  });

  const saveCommentMutation = useMutation({
    mutationFn: () =>
      setGroupJournalComment(groupId, {
        schedule_id: commentTarget!.scheduleId,
        client_id: commentTarget!.clientId,
        comment: commentDraft.trim(),
      }),
    onSuccess: () => {
      toast.success("Комментарий сохранён.");
      setCommentTarget(null);
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "journal"],
      });
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось сохранить комментарий."));
    },
  });

  const lessons = journalQuery.data?.lessons ?? [];
  const students: JournalStudentRow[] = journalQuery.data?.students ?? [];
  const isArchived = Boolean(journalQuery.data?.is_archived);

  React.useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
      onInitialSearchApplied?.();
    }
  }, [initialSearch, onInitialSearchApplied]);

  React.useEffect(() => {
    if (focusScheduleId && focusedHeaderRef.current) {
      focusedHeaderRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [focusScheduleId, lessons.length, subTab]);

  const renderGradeCell = (
    val: string | null | undefined,
    kind: "lesson" | "homework" | "checkpoint",
    onClick: () => void,
  ) => {
    const isN = val === "Н";
    const isU = val === "У";
    let cls =
      "mx-auto flex size-8 items-center justify-center rounded-[6px] text-[13px] font-semibold transition-colors hover:ring-1 hover:ring-[#2d5a4c] ";
    if (!val) {
      cls += "text-[#a0aec0] hover:bg-[#f1efea]";
    } else if (isN) {
      cls += "bg-[#fdf0ed] text-[#c0392b]";
    } else if (isU) {
      cls += "bg-[#f3f4f6] text-[#4b5563]";
    } else if (kind === "lesson") {
      cls += "bg-[#ebf5f0] text-[#1e6b4d]";
    } else if (kind === "homework") {
      cls += "bg-[#eef4fb] text-[#205ca3]";
    } else {
      cls += "bg-[#fdf6ed] text-[#b86b1b]";
    }

    return (
      <button
        type="button"
        disabled={isArchived}
        onClick={onClick}
        className={isArchived ? `${cls} cursor-default` : `${cls} cursor-pointer`}
      >
        {val || "—"}
      </button>
    );
  };

  return (
    <div className="space-y-4 rounded-[12px] border border-[#ebe8df] bg-white p-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab("grades")}
          className={
            subTab === "grades"
              ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-4 py-2 text-[13px] font-medium text-white"
              : "cursor-pointer rounded-[8px] border border-[#ebe8df] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568]"
          }
        >
          Оценки и посещаемость
        </button>
        <button
          type="button"
          onClick={() => setSubTab("comments")}
          className={
            subTab === "comments"
              ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-4 py-2 text-[13px] font-medium text-white"
              : "cursor-pointer rounded-[8px] border border-[#ebe8df] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568]"
          }
        >
          Комментарии к урокам
        </button>
      </div>

      {/* Search + Period */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[240px] flex-1 max-w-[340px]">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по ученику..."
            leadingIcon={<Search className="size-4 text-[#718096]" />}
          />
        </div>
        <DateRangePicker
          label="Период:"
          showClear
          value={dateRange}
          onChange={setDateRange}
        />
      </div>

      {subTab === "grades" && (
        <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#4a5568]">
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-[4px] bg-[#ebf5f0] px-1.5 py-0.5 font-semibold text-[#1e6b4d]">
              РЗ
            </span>
            Работа на занятии
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-[4px] bg-[#eef4fb] px-1.5 py-0.5 font-semibold text-[#205ca3]">
              ДЗ
            </span>
            Домашнее задание
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-[4px] bg-[#fdf6ed] px-1.5 py-0.5 font-semibold text-[#b86b1b]">
              КТ
            </span>
            Контрольная точка (по плану)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-[4px] bg-[#fdf0ed] px-1.5 py-0.5 font-semibold text-[#c0392b]">
              Н
            </span>
            Отсутствовал
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-[4px] bg-[#f3f4f6] px-1.5 py-0.5 font-semibold text-[#4b5563]">
              У
            </span>
            Уважительный пропуск
          </span>
        </div>
      )}

      {journalQuery.isLoading ? (
        <div className="py-8 text-center text-[14px] text-[#718096]">
          Загрузка журнала...
        </div>
      ) : students.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] p-6 text-center text-[13px] text-[#718096]">
          В группе пока нет активных учеников.
        </div>
      ) : lessons.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] p-6 text-center text-[13px] text-[#718096]">
          Занятия за выбранный период не найдены.
        </div>
      ) : subTab === "grades" ? (
        <div className="overflow-x-auto rounded-[10px] border border-[#ebe8df]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#ebe8df] bg-[#faf9f5]">
                <th
                  rowSpan={3}
                  className="sticky left-0 z-10 w-px whitespace-nowrap border-r border-[#ebe8df] bg-[#faf9f5] px-4 py-2 text-[12px] font-medium text-[#718096]"
                >
                  Ученик
                </th>
                {lessons.map((lesson) => {
                  const colSpan =
                    1 + lesson.homeworks.length + lesson.checkpoints.length;
                  const isFocused = focusScheduleId === lesson.schedule_id;
                  return (
                    <th
                      key={lesson.schedule_id}
                      ref={isFocused ? focusedHeaderRef : undefined}
                      colSpan={colSpan}
                      className={
                        isFocused
                          ? "border-r border-[#2d5a4c] bg-[#dff0e8] px-2 py-1.5 text-center ring-2 ring-inset ring-[#2d5a4c] last:border-r-0"
                          : "border-r border-[#ebe8df] px-2 py-1.5 text-center last:border-r-0"
                      }
                    >
                      <div className="text-[12px] font-semibold text-[#1a202c]">
                        Ур. {lesson.lesson_number ?? "—"}
                      </div>
                      <div className="text-[11px] font-normal text-[#718096]">
                        {formatShortDayMonth(lesson.scheduled_start_at)}
                      </div>
                    </th>
                  );
                })}
              </tr>
              <tr className="border-b border-[#ebe8df] bg-[#faf9f5]">
                {lessons.map((lesson) => (
                  <React.Fragment key={lesson.schedule_id}>
                    <th className="border-r border-[#ebe8df] bg-[#ebf5f0]/60 px-2 py-1 text-center text-[11px] font-semibold text-[#1e6b4d]">
                      РЗ
                    </th>
                    {lesson.homeworks.length > 0 && (
                      <th
                        colSpan={lesson.homeworks.length}
                        className="border-r border-[#ebe8df] bg-[#eef4fb]/60 px-2 py-1 text-center text-[11px] font-semibold text-[#205ca3]"
                      >
                        ДЗ
                      </th>
                    )}
                    {lesson.checkpoints.length > 0 && (
                      <th
                        colSpan={lesson.checkpoints.length}
                        className="border-r border-[#ebe8df] bg-[#fdf6ed]/60 px-2 py-1 text-center text-[11px] font-semibold text-[#b86b1b] last:border-r-0"
                      >
                        КТ
                      </th>
                    )}
                  </React.Fragment>
                ))}
              </tr>
              <tr className="border-b border-[#ebe8df] bg-[#faf9f5]">
                {lessons.map((lesson) => {
                  const isLessonHovered =
                    hoveredCell?.scheduleId === lesson.schedule_id &&
                    hoveredCell?.subColKey === "lesson";
                  return (
                    <React.Fragment key={lesson.schedule_id}>
                      <th
                        className={
                          isLessonHovered
                            ? "border-r border-[#ebe8df] bg-[#d6ede2] px-2 py-1 text-center text-[11px] font-bold text-[#1e6b4d] shadow-[inset_0_-2px_0_0_#2d5a4c] transition-colors"
                            : "border-r border-[#ebe8df] bg-[#ebf5f0]/60 px-2 py-1 text-center text-[11px] font-medium text-[#1e6b4d] transition-colors"
                        }
                      >
                        1
                      </th>
                      {lesson.homeworks.map((hw, idx) => {
                        const isHwHovered =
                          hoveredCell?.scheduleId === lesson.schedule_id &&
                          hoveredCell?.subColKey === `hw-${hw.id}`;
                        return (
                          <th
                            key={hw.id}
                            title={hw.title}
                            className={
                              isHwHovered
                                ? "border-r border-[#ebe8df] bg-[#dbe9fa] px-2 py-1 text-center text-[11px] font-bold text-[#205ca3] shadow-[inset_0_-2px_0_0_#2d5a4c] transition-colors"
                                : "border-r border-[#ebe8df] bg-[#eef4fb]/60 px-2 py-1 text-center text-[11px] font-medium text-[#205ca3] transition-colors"
                            }
                          >
                            {idx + 1}
                          </th>
                        );
                      })}
                      {lesson.checkpoints.map((cp, idx) => {
                        const isCpHovered =
                          hoveredCell?.scheduleId === lesson.schedule_id &&
                          hoveredCell?.subColKey === `cp-${cp.id}`;
                        return (
                          <th
                            key={cp.id}
                            title={cp.title}
                            className={
                              isCpHovered
                                ? "border-r border-[#ebe8df] bg-[#fae8d2] px-2 py-1 text-center text-[11px] font-bold text-[#b86b1b] shadow-[inset_0_-2px_0_0_#2d5a4c] transition-colors last:border-r-0"
                                : "border-r border-[#ebe8df] bg-[#fdf6ed]/60 px-2 py-1 text-center text-[11px] font-medium text-[#b86b1b] transition-colors last:border-r-0"
                            }
                          >
                            {idx + 1}
                          </th>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tr>
            </thead>
            <tbody
              className="divide-y divide-[#ebe8df]"
              onMouseLeave={() => setHoveredCell(null)}
            >
              {students.map((student) => {
                const isHoveredRow = hoveredCell?.clientId === student.client_id;
                return (
                <tr key={student.client_id} className="hover:bg-[#faf9f5]/70">
                  <td
                    className={
                      isHoveredRow
                        ? "sticky left-0 z-10 w-px whitespace-nowrap border-r border-[#ebe8df] bg-[#eaf7f0] px-4 py-2.5 shadow-[inset_-2px_0_0_0_#2d5a4c] transition-colors"
                        : "sticky left-0 z-10 w-px whitespace-nowrap border-r border-[#ebe8df] bg-white px-4 py-2.5 transition-colors"
                    }
                  >
                    <div
                      className={
                        isHoveredRow
                          ? "text-[14px] font-medium text-[#1e6b47]"
                          : "text-[14px] font-medium text-[#1a202c]"
                      }
                    >
                      <PersonShortName name={student.full_name} />
                    </div>
                    <div
                      className={
                        isHoveredRow
                          ? "text-[12px] text-[#1e6b47]"
                          : "text-[12px] text-[#718096]"
                      }
                    >
                      {student.attended_lessons}/{student.total_past_lessons} (
                      {student.attendance_percent}%)
                    </div>
                  </td>
                  {lessons.map((lesson) => {
                    const cell = student.cells[String(lesson.schedule_id)];
                    const handleHover = (subColKey: string) =>
                      setHoveredCell({
                        clientId: student.client_id,
                        scheduleId: lesson.schedule_id,
                        subColKey,
                      });
                    return (
                      <React.Fragment key={lesson.schedule_id}>
                        <td
                          onMouseEnter={() => handleHover("lesson")}
                          className="border-r border-[#ebe8df] p-1 text-center"
                        >
                          {renderGradeCell(
                            cell?.lesson_grade,
                            "lesson",
                            () =>
                              setGradeTarget({
                                scheduleId: lesson.schedule_id,
                                lessonNumber: lesson.lesson_number,
                                studentId: student.client_id,
                                studentName: student.full_name,
                                targetType: "lesson",
                                targetLabel: "РЗ",
                                currentValue: cell?.lesson_grade ?? null,
                              }),
                          )}
                        </td>
                        {lesson.homeworks.map((hw, idx) => {
                          const hwVal =
                            cell?.homework_grades?.[String(hw.id)] ?? null;
                          return (
                            <td
                              key={hw.id}
                              onMouseEnter={() => handleHover(`hw-${hw.id}`)}
                              className="border-r border-[#ebe8df] p-1 text-center"
                            >
                              {renderGradeCell(hwVal, "homework", () =>
                                setGradeTarget({
                                  scheduleId: lesson.schedule_id,
                                  lessonNumber: lesson.lesson_number,
                                  studentId: student.client_id,
                                  studentName: student.full_name,
                                  targetType: "homework",
                                  targetId: hw.id,
                                  targetLabel: `ДЗ ${idx + 1}`,
                                  currentValue: hwVal,
                                }),
                              )}
                            </td>
                          );
                        })}
                        {lesson.checkpoints.map((cp, idx) => {
                          const cpVal =
                            cell?.checkpoint_grades?.[String(cp.id)] ?? null;
                          return (
                            <td
                              key={cp.id}
                              onMouseEnter={() => handleHover(`cp-${cp.id}`)}
                              className="border-r border-[#ebe8df] p-1 text-center last:border-r-0"
                            >
                              {renderGradeCell(cpVal, "checkpoint", () =>
                                setGradeTarget({
                                  scheduleId: lesson.schedule_id,
                                  lessonNumber: lesson.lesson_number,
                                  studentId: student.client_id,
                                  studentName: student.full_name,
                                  targetType: "checkpoint",
                                  targetId: cp.id,
                                  targetLabel: `КТ ${idx + 1}`,
                                  currentValue: cpVal,
                                }),
                              )}
                            </td>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Sub-tab 2: Lesson Comments (486:9229) */
        <div className="overflow-x-auto rounded-[10px] border border-[#ebe8df]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#ebe8df] bg-[#faf9f5]">
                <th className="sticky left-0 z-10 w-px whitespace-nowrap border-r border-[#ebe8df] bg-[#faf9f5] px-4 py-2.5 text-[12px] font-medium text-[#718096]">
                  Ученик
                </th>
                {lessons.map((lesson) => {
                  const isFocused = focusScheduleId === lesson.schedule_id;
                  const isHoveredCol = hoveredCell?.scheduleId === lesson.schedule_id;
                  return (
                    <th
                      key={lesson.schedule_id}
                      ref={isFocused ? focusedHeaderRef : undefined}
                      className={
                        isHoveredCol
                          ? "min-w-[210px] border-r border-[#ebe8df] bg-[#eaf7f0] px-3 py-2 text-[12px] font-semibold text-[#1e6b47] shadow-[inset_0_-2px_0_0_#2d5a4c] transition-colors last:border-r-0"
                          : isFocused
                            ? "min-w-[210px] border-r border-[#2d5a4c] bg-[#dff0e8] px-3 py-2 text-[12px] font-semibold text-[#1a202c] ring-2 ring-inset ring-[#2d5a4c] last:border-r-0"
                            : "min-w-[210px] border-r border-[#ebe8df] px-3 py-2 text-[12px] font-semibold text-[#1a202c] transition-colors last:border-r-0"
                      }
                    >
                      <div>Ур. {lesson.lesson_number ?? "—"}</div>
                      <div
                        className={
                          isHoveredCol
                            ? "text-[11px] font-medium text-[#1e6b47]"
                            : "text-[11px] font-normal text-[#718096]"
                        }
                      >
                        {formatShortDayMonth(lesson.scheduled_start_at)}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody
              className="divide-y divide-[#ebe8df]"
              onMouseLeave={() => setHoveredCell(null)}
            >
              {students.map((student) => {
                const isHoveredRow = hoveredCell?.clientId === student.client_id;
                return (
                <tr key={student.client_id} className="hover:bg-[#faf9f5]/70">
                  <td
                    className={
                      isHoveredRow
                        ? "sticky left-0 z-10 w-px whitespace-nowrap border-r border-[#ebe8df] bg-[#eaf7f0] px-4 py-3 shadow-[inset_-2px_0_0_0_#2d5a4c] transition-colors"
                        : "sticky left-0 z-10 w-px whitespace-nowrap border-r border-[#ebe8df] bg-white px-4 py-3 transition-colors"
                    }
                  >
                    <div
                      className={
                        isHoveredRow
                          ? "text-[14px] font-medium text-[#1e6b47]"
                          : "text-[14px] font-medium text-[#1a202c]"
                      }
                    >
                      <PersonShortName name={student.full_name} />
                    </div>
                    <div
                      className={
                        isHoveredRow
                          ? "text-[12px] text-[#1e6b47]"
                          : "text-[12px] text-[#718096]"
                      }
                    >
                      {student.attended_lessons}/{student.total_past_lessons} (
                      {student.attendance_percent}%)
                    </div>
                  </td>
                  {lessons.map((lesson) => {
                    const comment =
                      student.cells[String(lesson.schedule_id)]?.comment ?? "";
                    return (
                      <td
                        key={lesson.schedule_id}
                        onMouseEnter={() =>
                          setHoveredCell({
                            clientId: student.client_id,
                            scheduleId: lesson.schedule_id,
                          })
                        }
                        className="border-r border-[#ebe8df] p-2 align-top last:border-r-0"
                      >
                        <button
                          type="button"
                          disabled={isArchived}
                          onClick={() => {
                            setCommentDraft(comment);
                            setCommentTarget({
                              scheduleId: lesson.schedule_id,
                              lessonNumber: lesson.lesson_number,
                              clientId: student.client_id,
                              studentName: student.full_name,
                              comment,
                            });
                          }}
                          className={
                            comment
                              ? "w-full cursor-pointer rounded-[8px] border border-[#ebe8df] bg-white px-3 py-2 text-left text-[12px] text-[#1a202c] hover:border-[#2d5a4c]"
                              : "w-full cursor-pointer rounded-[8px] border border-[#ebe8df] bg-[#faf9f5] px-3 py-2 text-left text-[12px] text-[#a0aec0] hover:border-[#2d5a4c]"
                          }
                        >
                          {comment || "Добавить комментарий..."}
                        </button>
                      </td>
                    );
                  })}
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <GradePickerModal
        target={gradeTarget}
        onClose={() => setGradeTarget(null)}
        loading={saveGradeMutation.isPending}
        onSave={(val) => {
          if (gradeTarget) {
            saveGradeMutation.mutate({ target: gradeTarget, value: val });
          }
        }}
      />

      <Dialog
        open={Boolean(commentTarget)}
        onOpenChange={(o) => !o && setCommentTarget(null)}
      >
        <DialogContent className="max-w-[460px]">
          <div className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Комментарий к уроку</DialogTitle>
              <DialogDescription>
                {commentTarget?.studentName} · Урок №{" "}
                {commentTarget?.lessonNumber ?? "—"}
              </DialogDescription>
            </DialogHeader>
            <Textarea
              rows={3}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              placeholder="Введите комментарий по работе ученика на уроке..."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCommentTarget(null)}
                disabled={saveCommentMutation.isPending}
              >
                Отмена
              </Button>
              <Button
                type="button"
                disabled={saveCommentMutation.isPending}
                onClick={() => saveCommentMutation.mutate()}
              >
                {saveCommentMutation.isPending ? "Сохранение..." : "Сохранить"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
