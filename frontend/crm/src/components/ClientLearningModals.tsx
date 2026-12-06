import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "lucide-react";
import {
  Button,
  type ClientLearningGroupItem,
  type ClientLearningLessonRow,
  type ClientPlannedAbsenceItem,
  cn,
  createClientPlannedAbsence,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  extractApiError,
  getClientLearningLessons,
  getClientLearningOverview,
  Input,
  parseRuDateToIso,
  revokeClientPlannedAbsence,
  Textarea,
  useToast,
} from "@lang-school/shared";

function formatDateRuShort(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function formatLessonsCountRu(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} урок`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} урока`;
  }
  return `${count} уроков`;
}

export interface CreatePlannedAbsenceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: number;
  clientName: string;
  /** Если список активных групп уже загружен на странице — можно передать его, иначе загрузится сам. */
  activeGroups?: ClientLearningGroupItem[];
  onSuccess?: () => void;
}

/** Модальное окно оформления планируемого пропуска (макет 616:2315). */
export function CreatePlannedAbsenceModal({
  open,
  onOpenChange,
  clientId,
  clientName,
  activeGroups,
  onSuccess,
}: CreatePlannedAbsenceModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [dateFromInput, setDateFromInput] = React.useState("");
  const [dateToInput, setDateToInput] = React.useState("");
  const [selectedGroupIds, setSelectedGroupIds] = React.useState<number[]>([]);
  const [description, setDescription] = React.useState("");

  const overviewQuery = useQuery({
    queryKey: ["client-learning-for-absence", clientId],
    queryFn: () => getClientLearningOverview(clientId),
    enabled: open && !activeGroups,
  });

  const groups = React.useMemo(
    () => activeGroups ?? overviewQuery.data?.active_groups ?? [],
    [activeGroups, overviewQuery.data?.active_groups],
  );

  React.useEffect(() => {
    if (!open) return;
    setDateFromInput("");
    setDateToInput("");
    setDescription("");
    setSelectedGroupIds(groups.map((g) => g.id));
  }, [open, clientId, groups]);

  const fromIso = parseRuDateToIso(dateFromInput) ?? "";
  const toIso = parseRuDateToIso(dateToInput) ?? "";
  const isDateRangeInvalid = Boolean(fromIso && toIso && toIso < fromIso);

  const createMutation = useMutation({
    mutationFn: () =>
      createClientPlannedAbsence(clientId, {
        absent_from: fromIso,
        absent_to: toIso,
        group_ids: selectedGroupIds,
        description: description.trim(),
      }),
    onSuccess: () => {
      toast.success("Планируемый пропуск оформлен.");
      void queryClient.invalidateQueries({
        queryKey: ["client-learning", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group"],
      });
      onSuccess?.();
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось оформить пропуск."));
    },
  });

  const toggleGroup = (gid: number) => {
    setSelectedGroupIds((prev) =>
      prev.includes(gid) ? prev.filter((id) => id !== gid) : [...prev, gid],
    );
  };

  const canSubmit = Boolean(
    fromIso &&
      toIso &&
      !isDateRangeInvalid &&
      selectedGroupIds.length > 0 &&
      !createMutation.isPending,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Оформление планируемого пропуска</DialogTitle>
            <p className="text-[13px] text-[#718096]">
              {clientName} • Укажите период и группы
            </p>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              fieldType="date"
              label="Дата начала"
              required
              value={dateFromInput}
              onChange={(e) => setDateFromInput(e.target.value)}
            />
            <Input
              fieldType="date"
              label="До какого"
              required
              value={dateToInput}
              onChange={(e) => setDateToInput(e.target.value)}
              error={
                isDateRangeInvalid
                  ? "Дата окончания раньше даты начала"
                  : undefined
              }
            />
          </div>

          <div className="space-y-2">
            <span className="text-[13px] font-semibold text-[#1a202c]">
              Выберите пропускаемые группы{" "}
              <span className="text-[#c0392b]">*</span>
            </span>

            {overviewQuery.isLoading ? (
              <div className="rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4 text-[13px] text-[#718096]">
                Загрузка групп клиента...
              </div>
            ) : groups.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] p-4 text-[13px] text-[#718096]">
                У клиента нет активных учебных групп.
              </div>
            ) : (
              <div className="max-h-[210px] space-y-2 overflow-y-auto pr-1">
                {groups.map((grp) => {
                  const checked = selectedGroupIds.includes(grp.id);
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => toggleGroup(grp.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors",
                        checked
                          ? "border-[#2d5a4c] bg-[#ebf5f0]/60"
                          : "border-[#ebe8df] bg-[#faf9f5] hover:border-[#d9d5ca]",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex size-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors",
                          checked
                            ? "border-[#2d5a4c] bg-[#2d5a4c] text-white"
                            : "border-[#d9d5ca] bg-white",
                        )}
                      >
                        {checked && <Check className="size-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-[#1a202c]">
                          {grp.code}
                        </div>
                        <div className="truncate text-[12px] text-[#718096]">
                          {grp.language_name || "Язык не указан"}
                          {grp.schedule_summary
                            ? ` • ${grp.schedule_summary}`
                            : ""}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Причина / комментарий
            </label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Семейный отпуск, справка по болезни..."
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createMutation.isPending}
            >
              Отмена
            </Button>
            <Button
              type="button"
              disabled={!canSubmit}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? "Сохранение..." : "Оформить пропуск"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface RevokePlannedAbsenceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  absence: ClientPlannedAbsenceItem | null;
  clientId: number;
  onSuccess?: () => void;
}

/** Модальное окно отзыва планируемого пропуска (макет 617:2404). */
export function RevokePlannedAbsenceModal({
  open,
  onOpenChange,
  absence,
  clientId,
  onSuccess,
}: RevokePlannedAbsenceModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [reasonType, setReasonType] = React.useState<
    "mistake" | "early_return"
  >("early_return");
  const [comment, setComment] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    setReasonType("early_return");
    setComment("");
  }, [open, absence?.id]);

  const revokeMutation = useMutation({
    mutationFn: () =>
      revokeClientPlannedAbsence(absence!.id, {
        reason_type: reasonType,
        comment: comment.trim(),
      }),
    onSuccess: () => {
      toast.success("Планируемый пропуск отозван.");
      void queryClient.invalidateQueries({
        queryKey: ["client-learning", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["study-group"],
      });
      onSuccess?.();
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось отозвать пропуск."));
    },
  });

  if (!absence) return null;

  const groupCodes = absence.groups.map((g) => g.code).join(", ");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Отзыв планируемого пропуска</DialogTitle>
            <p className="text-[13px] text-[#718096]">
              {formatDateRuShort(absence.absent_from)} —{" "}
              {formatDateRuShort(absence.absent_to)} • Группа {groupCodes}
            </p>
          </DialogHeader>

          <div className="space-y-2">
            <span className="text-[13px] font-semibold text-[#1a202c]">
              Причина <span className="text-[#c0392b]">*</span>
            </span>

            {(
              [
                {
                  id: "mistake",
                  title: "Ошибочное",
                  subtitle: "Пропуск оформлен неверно или по ошибке",
                },
                {
                  id: "early_return",
                  title: "Преждевременный выход",
                  subtitle: "Ученик вернулся к занятиям раньше срока",
                },
              ] as const
            ).map((opt) => {
              const selected = reasonType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReasonType(opt.id)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 rounded-[10px] border px-4 py-3 text-left transition-colors",
                    selected
                      ? "border-[#2d5a4c] bg-[#ebf5f0]/50"
                      : "border-[#ebe8df] bg-[#faf9f5] hover:border-[#d9d5ca]",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-5 shrink-0 items-center justify-center rounded-full border",
                      selected
                        ? "border-[#2d5a4c] bg-[#2d5a4c]"
                        : "border-[#c7c2b6] bg-white",
                    )}
                  >
                    {selected && (
                      <span className="size-2 rounded-full bg-white" />
                    )}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-[14px] font-semibold text-[#1a202c]">
                      {opt.title}
                    </span>
                    <span className="text-[12px] text-[#718096]">
                      {opt.subtitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Комментарий
            </label>
            <Textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Вернулся к занятиям по согласованию с родителем..."
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={revokeMutation.isPending}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-[#f5c6cb] bg-[#fdf2f2] text-[#c0392b] hover:bg-[#fbe4e4]"
              disabled={revokeMutation.isPending}
              onClick={() => revokeMutation.mutate()}
            >
              {revokeMutation.isPending ? "Отзыв..." : "Отозвать пропуск"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export type LearningKpiCategory =
  | "all"
  | "present"
  | "absent_excused"
  | "absent_unexcused";

export interface ClientLearningLessonsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: number;
  category: LearningKpiCategory;
  groups: { id: number; code: string }[];
}

const MODAL_META: Record<
  LearningKpiCategory,
  { title: string; badgeClass: string }
> = {
  all: {
    title: "Всего занятий",
    badgeClass: "border-[#ebe8df] bg-[#faf9f5] text-[#4a5568]",
  },
  present: {
    title: "Посещённые занятия",
    badgeClass: "border-[#cde5d9] bg-[#ebf5f0] text-[#1e6b4d]",
  },
  absent_excused: {
    title: "Уважительные пропуски",
    badgeClass: "border-[#f6e0b5] bg-[#fffaf0] text-[#b7791f]",
  },
  absent_unexcused: {
    title: "Пропуски без причины",
    badgeClass: "border-[#f5c6cb] bg-[#fdf2f2] text-[#c0392b]",
  },
};

function renderAttendanceBadge(status: ClientLearningLessonRow["attendance_status"]) {
  if (status === "present") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#ebf5f0] px-2.5 py-1 text-[12px] font-medium text-[#1e6b4d]">
        <CheckCircle2 className="size-3.5" />
        <span>Присутствовал</span>
      </span>
    );
  }
  if (status === "absent_excused") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fffaf0] px-2.5 py-1 text-[12px] font-medium text-[#b7791f]">
        <Clock className="size-3.5" />
        <span>Уваж. пропуск</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf2f2] px-2.5 py-1 text-[12px] font-medium text-[#c0392b]">
      <AlertCircle className="size-3.5" />
      <span>Отсутствовал</span>
    </span>
  );
}

/** Универсальная модалка детализации KPI с пагинацией и фильтрами (макеты 278:2492..2655). */
export function ClientLearningLessonsModal({
  open,
  onOpenChange,
  clientId,
  category,
  groups,
}: ClientLearningLessonsModalProps) {
  const [groupFilter, setGroupFilter] = React.useState("");
  const [dateFromInput, setDateFromInput] = React.useState("");
  const [dateToInput, setDateToInput] = React.useState("");
  const [page, setPage] = React.useState(1);
  const pageSize = 3;

  React.useEffect(() => {
    if (!open) return;
    setGroupFilter("");
    setDateFromInput("");
    setDateToInput("");
    setPage(1);
  }, [open, category]);

  const dateFrom = parseRuDateToIso(dateFromInput) ?? undefined;
  const dateTo = parseRuDateToIso(dateToInput) ?? undefined;

  const lessonsQuery = useQuery({
    queryKey: [
      "client-learning-lessons-modal",
      clientId,
      category,
      groupFilter,
      dateFrom ?? "",
      dateTo ?? "",
      page,
    ],
    queryFn: () =>
      getClientLearningLessons(clientId, {
        category,
        group: groupFilter ? Number(groupFilter) : undefined,
        date_from: dateFrom,
        date_to: dateTo,
        page,
        page_size: pageSize,
      }),
    enabled: open && clientId > 0,
  });

  const meta = MODAL_META[category];
  const totalCount = lessonsQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rows = lessonsQuery.data?.results ?? [];

  const badgeText =
    category === "present"
      ? `${formatLessonsCountRu(totalCount)} (${lessonsQuery.data?.attendance_percent ?? 0}%)`
      : formatLessonsCountRu(totalCount);

  const pageNumbers = React.useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const items: (number | "dots")[] = [1];
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    if (start > 2) items.push("dots");
    for (let p = start; p <= end; p += 1) items.push(p);
    if (end < totalPages - 1) items.push("dots");
    items.push(totalPages);
    return items;
  }, [page, totalPages]);

  const startIdx = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(page * pageSize, totalCount);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[700px]">
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2.5 pr-6">
              <DialogTitle>{meta.title}</DialogTitle>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold",
                  meta.badgeClass,
                )}
              >
                {category === "all" && <BookOpen className="size-3.5" />}
                {category === "present" && <CheckCircle2 className="size-3.5" />}
                {category === "absent_excused" && <Clock className="size-3.5" />}
                {category === "absent_unexcused" && (
                  <AlertCircle className="size-3.5" />
                )}
                <span>{badgeText}</span>
              </span>
            </div>
          </DialogHeader>

          {/* Фильтры по группе и датам */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
            <Input
              fieldType="select"
              label="Группа"
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Все группы"
              options={groups.map((g) => ({
                value: String(g.id),
                label: g.code,
              }))}
            />
            <Input
              fieldType="date"
              label="Дата с"
              value={dateFromInput}
              onChange={(e) => {
                setDateFromInput(e.target.value);
                setPage(1);
              }}
            />
            <Input
              fieldType="date"
              label="Дата по"
              value={dateToInput}
              onChange={(e) => {
                setDateToInput(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {/* Список уроков */}
          {lessonsQuery.isLoading ? (
            <div className="rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-6 text-center text-[13px] text-[#718096]">
              Загрузка занятий...
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] p-6 text-center text-[13px] text-[#718096]">
              Занятий по выбранным фильтрам не найдено.
            </div>
          ) : (
            <div className="space-y-2.5">
              {rows.map((row) => (
                <div
                  key={row.schedule_id}
                  className="flex flex-col gap-1.5 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5]/70 px-4 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[13px]">
                      <Calendar className="size-4 text-[#718096]" />
                      <span className="font-semibold text-[#1a202c]">
                        {formatDateRuShort(row.date)} ({row.weekday_label})
                      </span>
                      <span className="text-[#718096]">· {row.group_code}</span>
                    </div>
                    {renderAttendanceBadge(row.attendance_status)}
                  </div>
                  <p className="text-[13px] text-[#718096]">
                    {row.comment
                      ? row.attendance_status === "absent_excused"
                        ? `Причина: ${row.comment}`
                        : row.comment
                      : "Комментария нет"}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Пагинация */}
          {totalCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[13px] text-[#718096]">
              <span>
                Показано {startIdx}–{endIdx} из {totalCount}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[#4a5568] hover:bg-[#f1efea] disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Предыдущая страница"
                >
                  <ChevronLeft className="size-4" />
                </button>
                {pageNumbers.map((item, idx) =>
                  item === "dots" ? (
                    <span
                      key={`dots-${idx}`}
                      className="inline-flex size-8 items-center justify-center text-[#718096]"
                    >
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      className={cn(
                        "inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[13px] font-medium transition-colors",
                        item === page
                          ? "bg-[#2d5a4c] text-white"
                          : "text-[#1a202c] hover:bg-[#f1efea]",
                      )}
                    >
                      {item}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[#4a5568] hover:bg-[#f1efea] disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Следующая страница"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
