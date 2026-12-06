import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Button,
  type ClientLearningGroupItem,
  type ClientLearningLessonRow,
  type ClientPlannedAbsenceItem,
  cn,
  DateRangePicker,
  type DateRangeValue,
  getClientLearningOverview,
} from "@lang-school/shared";

import {
  ClientLearningLessonsModal,
  CreatePlannedAbsenceModal,
  type LearningKpiCategory,
  RevokePlannedAbsenceModal,
} from "./ClientLearningModals";

/**
 * Преобразует дату формата YYYY-MM-DD в строку ДД.ММ.ГГГГ.
 *
 * @param iso Дата в формате YYYY-MM-DD.
 */
function formatDateRu(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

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
 * Отображает бейдж статуса посещаемости занятия в таблице группы.
 *
 * @param status Статус посещаемости занятия.
 */
function renderLessonStatusBadge(
  status: ClientLearningLessonRow["attendance_status"],
) {
  if (status === "present") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-[12px] font-medium text-[#1e6b4d]">
        <Check className="size-3.5" />
        <span>Присутствовал</span>
      </span>
    );
  }
  if (status === "absent_excused") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#fffaf0] px-2.5 py-0.5 text-[12px] font-medium text-[#b7791f]">
        <Clock className="size-3.5" />
        <span>Уваж. пропуск</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf2f2] px-2.5 py-0.5 text-[12px] font-medium text-[#c0392b]">
      <AlertCircle className="size-3.5" />
      <span>Отсутствовал</span>
    </span>
  );
}

interface GroupAccordionCardProps {
  group: ClientLearningGroupItem;
  expanded: boolean;
  onToggle: () => void;
  dateRange: DateRangeValue;
  onDateRangeChange: (next: DateRangeValue) => void;
}

/**
 * Раскрываемая карточка учебной группы ученика с фильтром по датам и историей занятий.
 */
function GroupAccordionCard({
  group,
  expanded,
  onToggle,
  dateRange,
  onDateRangeChange,
}: GroupAccordionCardProps) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-[#ebe8df] bg-white">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-6 py-4 text-left hover:bg-[#faf9f5]/60"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/groups/${group.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-[15px] font-bold text-[#1a202c] hover:text-[#2d5a4c] hover:underline"
          >
            {group.code}
          </Link>
          {group.name && group.name !== group.code && (
            <span className="text-[14px] text-[#4a5568]">{group.name}</span>
          )}
          {group.has_active_absence ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#fffaf0] px-2.5 py-0.5 text-[12px] font-medium text-[#b7791f]">
              <Clock className="size-3.5" />
              <span>Уваж. пропуск</span>
            </span>
          ) : group.is_member_active && group.lifecycle_status !== "archived" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-[12px] font-medium text-[#1e6b4d]">
              <Check className="size-3.5" />
              <span>Посещает</span>
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-[12px] font-medium text-[#718096]">
              Завершена
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[13px] font-medium text-[#1a202c]">
          <span>
            Посещаемость: {group.attended_count} / {group.total_count} (
            {group.attendance_percent}%)
          </span>
          {expanded ? (
            <ChevronUp className="size-4 text-[#718096]" />
          ) : (
            <ChevronDown className="size-4 text-[#718096]" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-[#ebe8df] px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[14px] font-semibold text-[#1a202c]">
              Журнал успеваемости, пропусков и комментариев (по датам)
            </span>
            <DateRangePicker
              label="Период:"
              showClear
              value={dateRange}
              onChange={onDateRangeChange}
            />
          </div>

          {group.lessons.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] p-5 text-center text-[13px] text-[#718096]">
              Занятий за выбранный период нет.
            </div>
          ) : (
            <div className="space-y-2.5 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-3">
              {group.lessons.map((lesson) => {
                const hasAnyGrade =
                  lesson.lesson_grades.length > 0 ||
                  lesson.homework_grades.length > 0 ||
                  lesson.checkpoint_grades.length > 0;

                return (
                  <div
                    key={lesson.schedule_id}
                    className="flex flex-col gap-2 rounded-[10px] border border-[#ebe8df] bg-white px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Calendar className="size-4 text-[#718096]" />
                        <span className="text-[13px] font-semibold text-[#1a202c]">
                          {formatDateRu(lesson.date)} ({lesson.weekday_label})
                        </span>
                        {renderLessonStatusBadge(lesson.attendance_status)}
                      </div>

                      {hasAnyGrade ? (
                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          {lesson.lesson_grades.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#718096]">
                              <span>РЗ:</span>
                              {lesson.lesson_grades.map((g, idx) => (
                                <span
                                  key={`lz-${idx}`}
                                  className="inline-flex min-w-[22px] items-center justify-center rounded-[5px] bg-[#ebf5f0] px-1.5 py-0.5 font-semibold text-[#1e6b4d]"
                                >
                                  {g}
                                </span>
                              ))}
                            </span>
                          )}
                          {lesson.homework_grades.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#718096]">
                              <span>ДЗ:</span>
                              {lesson.homework_grades.map((g, idx) => (
                                <span
                                  key={`hw-${idx}`}
                                  className="inline-flex min-w-[22px] items-center justify-center rounded-[5px] bg-[#ebf4ff] px-1.5 py-0.5 font-semibold text-[#2b6cb0]"
                                >
                                  {g}
                                </span>
                              ))}
                            </span>
                          )}
                          {lesson.checkpoint_grades.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#718096]">
                              <span>КТ:</span>
                              {lesson.checkpoint_grades.map((g, idx) => (
                                <span
                                  key={`cp-${idx}`}
                                  className="inline-flex min-w-[22px] items-center justify-center rounded-[5px] bg-[#fffaf0] px-1.5 py-0.5 font-semibold text-[#b7791f]"
                                >
                                  {g}
                                </span>
                              ))}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[12px] text-[#9ca3af]">
                          Без оценок
                        </span>
                      )}
                    </div>

                    {lesson.comment && (
                      <p className="text-[13px] text-[#4a5568]">
                        {lesson.attendance_status === "absent_excused"
                          ? `Пропуск: ${lesson.comment}`
                          : lesson.comment}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface ClientLearningTabProps {
  clientId: number;
  clientName: string;
  isArchived: boolean;
}

/** Вкладка «Обучение» в карточке клиента (макет 209:3969). */
export function ClientLearningTab({
  clientId,
  clientName,
  isArchived,
}: ClientLearningTabProps) {
  const [dateRange, setDateRange] = React.useState<DateRangeValue>({
    start: null,
    end: null,
  });
  const [expandedGroupIds, setExpandedGroupIds] = React.useState<number[]>([]);
  const [createAbsenceOpen, setCreateAbsenceOpen] = React.useState(false);
  const [revokeTarget, setRevokeTarget] =
    React.useState<ClientPlannedAbsenceItem | null>(null);
  const [kpiModalCategory, setKpiModalCategory] =
    React.useState<LearningKpiCategory | null>(null);

  const dateFrom = dateRange.start ? toIsoDateLocal(dateRange.start) : undefined;
  const dateTo = dateRange.end ? toIsoDateLocal(dateRange.end) : undefined;

  const overviewQuery = useQuery({
    queryKey: ["client-learning", clientId, dateFrom ?? "", dateTo ?? ""],
    queryFn: () =>
      getClientLearningOverview(clientId, {
        date_from: dateFrom,
        date_to: dateTo,
      }),
    enabled: clientId > 0,
  });

  const activeGroups = React.useMemo(
    () => overviewQuery.data?.active_groups ?? [],
    [overviewQuery.data?.active_groups],
  );
  const completedGroups = React.useMemo(
    () => overviewQuery.data?.completed_groups ?? [],
    [overviewQuery.data?.completed_groups],
  );
  const plannedAbsences = overviewQuery.data?.planned_absences ?? [];
  const kpi = overviewQuery.data?.kpi ?? {
    total_lessons: 0,
    attended_lessons: 0,
    excused_absences: 0,
    unexcused_absences: 0,
    attendance_percent: 0,
  };

  // По умолчанию раскрываем первую активную группу
  React.useEffect(() => {
    if (activeGroups.length > 0 && expandedGroupIds.length === 0) {
      setExpandedGroupIds([activeGroups[0].id]);
    }
  }, [activeGroups, expandedGroupIds.length]);

  const toggleGroup = (gid: number) => {
    setExpandedGroupIds((prev) =>
      prev.includes(gid) ? prev.filter((id) => id !== gid) : [...prev, gid],
    );
  };

  if (overviewQuery.isLoading) {
    return (
      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#718096]">
        Загрузка данных об обучении...
      </div>
    );
  }

  const allGroupsForModal = [...activeGroups, ...completedGroups].map((g) => ({
    id: g.id,
    code: g.code,
  }));

  return (
    <div className="space-y-5">
      {/* 4 KPI карточки */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            {
              category: "all",
              label: "Всего занятий",
              value: kpi.total_lessons,
              valueClass: "text-[#1a202c]",
            },
            {
              category: "present",
              label: "Посещено",
              value: kpi.attended_lessons,
              valueClass: "text-[#1e6b4d]",
            },
            {
              category: "absent_excused",
              label: "Пропуск (по уважительной причине)",
              value: kpi.excused_absences,
              valueClass: "text-[#b7791f]",
            },
            {
              category: "absent_unexcused",
              label: "Без уважительной причины",
              value: kpi.unexcused_absences,
              valueClass: "text-[#c0392b]",
            },
          ] as const
        ).map((card) => (
          <div
            key={card.category}
            className="flex flex-col justify-between gap-2 rounded-[12px] border border-[#ebe8df] bg-white px-5 py-4"
          >
            <span className="text-[12px] text-[#718096]">{card.label}</span>
            <div className="flex items-end justify-between gap-2">
              <span
                className={cn(
                  "text-[26px] font-bold leading-none",
                  card.valueClass,
                )}
              >
                {card.value}
              </span>
              <button
                type="button"
                onClick={() => setKpiModalCategory(card.category)}
                className="inline-flex cursor-pointer items-center gap-1 text-[13px] font-medium text-[#1a202c] hover:text-[#2d5a4c]"
              >
                <span>Подробнее</span>
                <ArrowRight className="size-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Планируемые пропуски */}
      <div className="space-y-3 rounded-[12px] border border-[#ebe8df] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-[16px] font-bold text-[#1a202c]">
              Планируемые пропуски ({plannedAbsences.length})
            </h2>
            <span className="text-[13px] text-[#718096]">
              Отмеченные группы автоматически получают статус «Уваж. пропуск» на
              выбранный период
            </span>
          </div>
          {!isArchived && activeGroups.length > 0 && (
            <Button
              type="button"
              onClick={() => setCreateAbsenceOpen(true)}
              leadingIcon={<Plus className="size-4" />}
            >
              Оформить пропуск
            </Button>
          )}
        </div>

        {plannedAbsences.length === 0 ? (
          <p className="text-[13px] text-[#718096]">
            Активных планируемых пропусков нет.
          </p>
        ) : (
          <div className="space-y-2.5">
            {plannedAbsences.map((abs) => (
              <div
                key={abs.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#f6e0b5] bg-[#fffaf0] px-4 py-3"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold text-[#1a202c]">
                      {formatDateRu(abs.absent_from)} —{" "}
                      {formatDateRu(abs.absent_to)}
                    </span>
                    <span className="rounded-full border border-[#d9d5ca] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#4a5568]">
                      Уваж. пропуск
                    </span>
                  </div>
                  <span className="text-[12px] text-[#718096]">
                    Группы: {abs.groups.map((g) => g.code).join(", ")}
                    {abs.description ? ` • Причина: ${abs.description}` : ""}
                  </span>
                </div>

                {!isArchived && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-[#f5c6cb] bg-[#fdf2f2] text-[#c0392b] hover:bg-[#fbe4e4]"
                    onClick={() => setRevokeTarget(abs)}
                  >
                    Отозвать пропуск
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Текущие группы */}
      <div className="space-y-3">
        <h2 className="text-[16px] font-bold text-[#1a202c]">Текущие группы</h2>
        {activeGroups.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[#d9d5ca] bg-white p-6 text-center text-[13px] text-[#718096]">
            Клиент сейчас не состоит ни в одной активной учебной группе.
          </div>
        ) : (
          <div className="space-y-3">
            {activeGroups.map((grp) => (
              <GroupAccordionCard
                key={grp.id}
                group={grp}
                expanded={expandedGroupIds.includes(grp.id)}
                onToggle={() => toggleGroup(grp.id)}
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
              />
            ))}
          </div>
        )}
      </div>

      {/* Завершённые группы */}
      <div className="space-y-3">
        <h2 className="text-[16px] font-bold text-[#1a202c]">
          Завершённые группы
        </h2>
        {completedGroups.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-[#d9d5ca] bg-white p-6 text-center text-[13px] text-[#718096]">
            Завершённых групп нет.
          </div>
        ) : (
          <div className="space-y-3">
            {completedGroups.map((grp) => (
              <GroupAccordionCard
                key={grp.id}
                group={grp}
                expanded={expandedGroupIds.includes(grp.id)}
                onToggle={() => toggleGroup(grp.id)}
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
              />
            ))}
          </div>
        )}
      </div>

      {/* Модалки */}
      <CreatePlannedAbsenceModal
        open={createAbsenceOpen}
        onOpenChange={setCreateAbsenceOpen}
        clientId={clientId}
        clientName={clientName}
        activeGroups={activeGroups}
        onSuccess={() => void overviewQuery.refetch()}
      />

      <RevokePlannedAbsenceModal
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        absence={revokeTarget}
        clientId={clientId}
        onSuccess={() => void overviewQuery.refetch()}
      />

      {kpiModalCategory && (
        <ClientLearningLessonsModal
          open={Boolean(kpiModalCategory)}
          onOpenChange={(open) => {
            if (!open) setKpiModalCategory(null);
          }}
          clientId={clientId}
          category={kpiModalCategory}
          groups={allGroupsForModal}
        />
      )}
    </div>
  );
}
