import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Info, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Button,
  type DashboardKpiItem,
  type DashboardTone,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  type DirectorDashboardPayload,
  fetchStaffDashboard,
  Input,
  type ManagerDashboardPayload,
  type MethodistDashboardPayload,
  type StaffDashboardResponse,
  StatusBadge,
  type StatusBadgeStatus,
  type TeacherDashboardPayload,
} from "@lang-school/shared";

const TONE_TO_BADGE: Record<DashboardTone, StatusBadgeStatus> = {
  danger: "error",
  warning: "on_hold",
  info: "open_set",
  success: "active",
  neutral: "archived",
};

/**
 * Преобразует тональность дашборда в статус бейджа дизайн-системы.
 */
function toneToBadgeStatus(tone: DashboardTone): StatusBadgeStatus {
  return TONE_TO_BADGE[tone] ?? "archived";
}

/**
 * Сетка карточек KPI (2 широкие или 4 компактные в зависимости от количества).
 */
function KpiGrid({
  items,
  onInspect,
}: {
  items: DashboardKpiItem[];
  onInspect: (kpi: DashboardKpiItem) => void;
}) {
  const colsClass =
    items.length <= 2
      ? "grid-cols-1 md:grid-cols-2"
      : items.length === 3
        ? "grid-cols-1 md:grid-cols-3"
        : items.length === 5
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
          : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";

  return (
    <div className={`grid gap-4 ${colsClass}`}>
      {items.map((kpi) => {
        const subtitleColorClass =
          kpi.subtitle_tone === "success"
            ? "font-medium text-[#166534]"
            : kpi.subtitle_tone === "danger"
              ? "font-medium text-[#b42318]"
              : "text-[#718096]";

        return (
          <div
            key={kpi.key}
            className="rounded-[12px] border border-[#ebe8df] bg-white px-[25px] py-[21px]"
          >
            <div className="flex items-start justify-between gap-2">
              <p
                title={kpi.title}
                className="truncate text-[13px] font-medium leading-[18px] text-[#718096]"
              >
                {kpi.title}
              </p>
              <button
                type="button"
                onClick={() => onInspect(kpi)}
                title="Подробнее"
                aria-label={`Подробнее: ${kpi.title}`}
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-[#ebe8df] bg-[#fdfcfa] text-[#718096] transition-colors hover:border-[#26513c]/40 hover:bg-[#ebf5f0] hover:text-[#26513c]"
              >
                <Info className="size-3.5" />
              </button>
            </div>
            <p className="mt-2 text-[28px] font-bold leading-[32px] text-[#1a202c]">
              {kpi.value}
            </p>
            <p
              title={kpi.subtitle}
              className={`mt-2 truncate text-[12px] leading-[16px] ${subtitleColorClass}`}
            >
              {kpi.subtitle}
            </p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Кнопка переключения вкладки на рабочем столе со счётчиком элементов.
 */
function DashboardTabButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "inline-flex items-center gap-2 rounded-[8px] bg-[#26513c] px-4 py-2 text-[13px] font-medium text-white transition-colors"
          : "inline-flex items-center gap-2 rounded-[8px] border border-[#ebe8df] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568] transition-colors hover:bg-[#f6f4ef]"
      }
    >
      <span>{label}</span>
      {typeof count === "number" && (
        <span
          className={
            active
              ? "rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white"
              : "rounded-full bg-[#f1efe9] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[#4a5568]"
          }
        >
          {count}
        </span>
      )}
    </button>
  );
}

/**
 * Унифицированная строка рабочего списка с левым бейджем, описанием и переходом.
 */
function DashboardActionRow({
  leftBadge,
  title,
  subtitle,
  rightBadge,
  actionLabel,
  onAction,
}: {
  leftBadge?: { label: string; status: StatusBadgeStatus };
  title: string;
  subtitle: string;
  rightBadge?: { label: string; status: StatusBadgeStatus };
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-[10px] border border-[#ebe8df] bg-[#fdfcfa] px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        {leftBadge && (
          <div className="shrink-0">
            <StatusBadge
              status={leftBadge.status}
              label={leftBadge.label}
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p
            title={title}
            className="truncate text-[14px] font-medium text-[#1a202c]"
          >
            {title}
          </p>
          <p
            title={subtitle}
            className="mt-0.5 truncate text-[12px] text-[#718096]"
          >
            {subtitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
        {rightBadge && (
          <StatusBadge
            status={rightBadge.status}
            label={rightBadge.label}
          />
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onAction}
          className="text-[#26513c] hover:bg-[#ebf5f0]"
        >
          <span>{actionLabel}</span>
          <ChevronRight className="ml-1 size-4" />
        </Button>
      </div>
    </div>
  );
}

/**
 * Пустое состояние списка на рабочем столе.
 */
function EmptyDashboardList({ message }: { message: string }) {
  return (
    <div className="rounded-[10px] border border-dashed border-[#dfd9cc] bg-[#fdfcfa] px-4 py-8 text-center text-[13px] text-[#718096]">
      {message}
    </div>
  );
}

const DASHBOARD_LIST_PAGE_SIZE = 5;

/**
 * Разбивает список элементов на страницы для отображения в таблицах и модалках.
 */
function paginateItems<T>(
  items: T[],
  page: number,
  pageSize = DASHBOARD_LIST_PAGE_SIZE,
): { items: T[]; currentPage: number; totalPages: number; totalItems: number } {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    currentPage,
    totalPages,
    totalItems,
  };
}

/**
 * Панель пагинации, оформленная единообразно со списками сущностей (`DataTable`).
 */
function DashboardPagination({
  page,
  totalPages,
  shownCount,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  shownCount: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalItems === 0) {
    return null;
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle,#ebe8df)] pt-3 text-[13px] text-[var(--text-secondary,#4a5568)]">
      <span>
        Показано {shownCount} из {totalItems}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="size-8 px-0"
          aria-label="Предыдущая страница"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={
              p === page
                ? "inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--brand-primary,#2d5a4c)] text-[13px] font-medium text-[var(--text-on-dark,#f7fafc)] transition-colors"
                : "inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[13px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-hover,#f1efea)]"
            }
          >
            {p}
          </button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="size-8 px-0"
          aria-label="Следующая страница"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

type ManagerCategoryFilter =
  | "all"
  | "application"
  | "consent"
  | "schedule"
  | "truancy"
  | "graduation";

const MANAGER_CATEGORY_CHIPS: Array<{
  key: ManagerCategoryFilter;
  label: string;
}> = [
  { key: "all", label: "Все" },
  { key: "application", label: "Заявки" },
  { key: "consent", label: "Допуск (63/152-ФЗ)" },
  { key: "schedule", label: "Расписание" },
  { key: "truancy", label: "Прогулы" },
  { key: "graduation", label: "Выпуск" },
];

/**
 * Представление рабочего стола администратора (`manager`).
 */
function ManagerDashboardView({
  data,
  onInspectKpi,
}: {
  data: ManagerDashboardPayload;
  onInspectKpi: (kpi: DashboardKpiItem) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"notifications" | "open_groups">("notifications");
  const [category, setCategory] = useState<ManagerCategoryFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [tab, category, search]);

  const q = search.trim().toLowerCase();

  const filteredNotifications = useMemo(() => {
    return data.notifications.filter((item) => {
      if (category !== "all" && item.category !== category) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.status_label.toLowerCase().includes(q)
      );
    });
  }, [data.notifications, category, q]);

  const filteredOpenGroups = useMemo(() => {
    if (!q) {
      return data.open_groups;
    }
    return data.open_groups.filter(
      (grp) =>
        grp.code.toLowerCase().includes(q) ||
        grp.name.toLowerCase().includes(q) ||
        grp.language_name.toLowerCase().includes(q),
    );
  }, [data.open_groups, q]);

  const pagedNotifications = useMemo(
    () => paginateItems(filteredNotifications, page),
    [filteredNotifications, page],
  );
  const pagedOpenGroups = useMemo(
    () => paginateItems(filteredOpenGroups, page),
    [filteredOpenGroups, page],
  );
  const activePagination =
    tab === "notifications" ? pagedNotifications : pagedOpenGroups;

  const priorityToStatus = (
    priority: "critical" | "urgent" | "planned",
  ): StatusBadgeStatus => {
    if (priority === "critical") return "error";
    if (priority === "urgent") return "on_hold";
    return "open_set";
  };

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} onInspect={onInspectKpi} />

      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <DashboardTabButton
              active={tab === "notifications"}
              label="Уведомления"
              count={data.notifications.length}
              onClick={() => setTab("notifications")}
            />
            <DashboardTabButton
              active={tab === "open_groups"}
              label="Набор в группы"
              count={data.open_groups.length}
              onClick={() => setTab("open_groups")}
            />
          </div>

          <div className="w-full sm:w-[290px]">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === "notifications"
                  ? "Поиск по ФИО, группе, заявке..."
                  : "Поиск по группе или направлению..."
              }
              leadingIcon={<Search className="size-4 text-[#718096]" />}
            />
          </div>
        </div>

        {tab === "notifications" && (
          <div className="mt-4 flex flex-wrap gap-2">
            {MANAGER_CATEGORY_CHIPS.map((chip) => {
              const active = category === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setCategory(chip.key)}
                  className={
                    active
                      ? "rounded-full bg-[#ebf5f0] px-3 py-1 text-[12px] font-medium text-[#26513c] ring-1 ring-[#26513c]/30"
                      : "rounded-full border border-[#ebe8df] bg-[#fdfcfa] px-3 py-1 text-[12px] font-medium text-[#718096] hover:bg-[#f6f4ef]"
                  }
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {tab === "notifications" ? (
            pagedNotifications.items.length > 0 ? (
              pagedNotifications.items.map((item) => (
                <DashboardActionRow
                  key={item.id}
                  leftBadge={{
                    label: item.priority_label,
                    status: priorityToStatus(item.priority),
                  }}
                  title={item.title}
                  subtitle={item.subtitle}
                  rightBadge={
                    item.status_label
                      ? {
                          label: item.status_label,
                          status:
                            item.category === "application"
                              ? item.status === "new"
                                ? "new"
                                : "in_progress"
                              : "no_background",
                        }
                      : undefined
                  }
                  actionLabel={item.action_label}
                  onAction={() => navigate(item.action_url)}
                />
              ))
            ) : (
              <EmptyDashboardList message="Нет уведомлений по выбранным фильтрам." />
            )
          ) : pagedOpenGroups.items.length > 0 ? (
            pagedOpenGroups.items.map((grp) => {
              const startBadge =
                grp.days_until_start === null
                  ? "Без даты"
                  : grp.days_until_start <= 0
                    ? "Старт сегодня"
                    : `Через ${grp.days_until_start} дн.`;
              const startStatus: StatusBadgeStatus =
                grp.days_until_start !== null && grp.days_until_start <= 2
                  ? "on_hold"
                  : "open_set";

              return (
                <DashboardActionRow
                  key={grp.group_id}
                  leftBadge={{ label: startBadge, status: startStatus }}
                  title={`${grp.code} · ${grp.language_name}`}
                  subtitle={`${grp.schedule_summary} · Свободно ${grp.free_seats} из ${grp.capacity} мест`}
                  rightBadge={
                    grp.missing_consents_count > 0
                      ? {
                          label: `Без 63/152-ФЗ: ${grp.missing_consents_count}`,
                          status: "error",
                        }
                      : { label: "Документы ОК", status: "active" }
                  }
                  actionLabel="Открыть группу"
                  onAction={() => navigate(grp.action_url)}
                />
              );
            })
          ) : (
            <EmptyDashboardList message="Нет открытых наборов в группы." />
          )}
        </div>

        <DashboardPagination
          page={activePagination.currentPage}
          totalPages={activePagination.totalPages}
          shownCount={activePagination.items.length}
          totalItems={activePagination.totalItems}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

/**
 * Представление рабочего стола преподавателя (`teacher`).
 */
function TeacherDashboardView({
  data,
  onInspectKpi,
}: {
  data: TeacherDashboardPayload;
  onInspectKpi: (kpi: DashboardKpiItem) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"today" | "unfilled">("today");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [tab]);

  const pagedToday = useMemo(
    () => paginateItems(data.today_lessons, page),
    [data.today_lessons, page],
  );
  const pagedUnfilled = useMemo(
    () => paginateItems(data.unfilled_journals, page),
    [data.unfilled_journals, page],
  );
  const activePagination = tab === "today" ? pagedToday : pagedUnfilled;

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} onInspect={onInspectKpi} />

      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <DashboardTabButton
            active={tab === "today"}
            label="Сегодня"
            count={data.today_lessons.length}
            onClick={() => setTab("today")}
          />
          <DashboardTabButton
            active={tab === "unfilled"}
            label="Незаполненные журналы"
            count={data.unfilled_journals.length}
            onClick={() => setTab("unfilled")}
          />
        </div>

        <div className="mt-4 space-y-2.5">
          {tab === "today" ? (
            pagedToday.items.length > 0 ? (
              pagedToday.items.map((lesson) => {
                const blockedHint =
                  lesson.blocked_students_count > 0
                    ? ` · Недопуск 63/152-ФЗ: ${lesson.blocked_students_count}`
                    : "";
                const lessonNum = lesson.lesson_number
                  ? `Урок № ${lesson.lesson_number} · `
                  : "";
                return (
                  <DashboardActionRow
                    key={lesson.schedule_id}
                    title={`${lesson.time_range} · ${lesson.group_code}`}
                    subtitle={`${lesson.classroom_name} · ${lessonNum}${lesson.topic}${blockedHint}`}
                    rightBadge={{
                      label: lesson.status_label,
                      status: toneToBadgeStatus(lesson.status_tone),
                    }}
                    actionLabel="В журнал"
                    onAction={() => navigate(lesson.action_url)}
                  />
                );
              })
            ) : (
              <EmptyDashboardList message="На сегодня занятий нет." />
            )
          ) : pagedUnfilled.items.length > 0 ? (
            pagedUnfilled.items.map((item) => (
              <DashboardActionRow
                key={item.schedule_id}
                leftBadge={{
                  label: item.is_today ? "До 00:00" : item.date_label,
                  status: item.is_today ? "on_hold" : "error",
                }}
                title={`${item.group_code} · ${item.date_label} (${item.time_range})`}
                subtitle={`Заполнено оценок: ${item.filled_count} из ${item.total_count}`}
                actionLabel="В журнал"
                onAction={() => navigate(item.action_url)}
              />
            ))
          ) : (
            <EmptyDashboardList message="Все журналы заполнены вовремя." />
          )}
        </div>

        <DashboardPagination
          page={activePagination.currentPage}
          totalPages={activePagination.totalPages}
          shownCount={activePagination.items.length}
          totalItems={activePagination.totalItems}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

/**
 * Представление рабочего стола руководителя (`admin`).
 */
function DirectorDashboardView({
  data,
  onInspectKpi,
}: {
  data: DirectorDashboardPayload;
  onInspectKpi: (kpi: DashboardKpiItem) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"directions" | "open_groups" | "decisions">(
    "directions",
  );
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [tab]);

  const pagedDirections = useMemo(
    () => paginateItems(data.directions, page),
    [data.directions, page],
  );
  const pagedOpenGroups = useMemo(
    () => paginateItems(data.open_groups, page),
    [data.open_groups, page],
  );
  const pagedDecisions = useMemo(
    () => paginateItems(data.decisions, page),
    [data.decisions, page],
  );
  const activePagination =
    tab === "directions"
      ? pagedDirections
      : tab === "open_groups"
        ? pagedOpenGroups
        : pagedDecisions;

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} onInspect={onInspectKpi} />

      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <DashboardTabButton
            active={tab === "directions"}
            label="Ситуация по направлениям"
            onClick={() => setTab("directions")}
          />
          <DashboardTabButton
            active={tab === "open_groups"}
            label="Открытые наборы"
            count={data.open_groups.length}
            onClick={() => setTab("open_groups")}
          />
          <DashboardTabButton
            active={tab === "decisions"}
            label="Требуют решения"
            count={data.decisions.length}
            onClick={() => setTab("decisions")}
          />
        </div>

        <div className="mt-4 space-y-2.5">
          {tab === "directions" ? (
            pagedDirections.items.length > 0 ? (
              pagedDirections.items.map((dir) => (
                <DashboardActionRow
                  key={dir.language_name}
                  title={`${dir.language_name} · Активных групп: ${dir.active_groups}`}
                  subtitle={`Учеников: ${dir.students_count} · Заполняемость ${dir.fill_percent}% · Открыто наборов: ${dir.open_groups}`}
                  rightBadge={{
                    label: dir.status_label,
                    status: toneToBadgeStatus(dir.status_tone),
                  }}
                  actionLabel="К группам"
                  onAction={() => navigate(dir.action_url)}
                />
              ))
            ) : (
              <EmptyDashboardList message="Нет активных направлений обучения." />
            )
          ) : tab === "open_groups" ? (
            pagedOpenGroups.items.length > 0 ? (
              pagedOpenGroups.items.map((grp) => (
                <DashboardActionRow
                  key={grp.group_id}
                  title={`${grp.code} · ${grp.language_name}`}
                  subtitle={`Преподаватель: ${grp.teacher_name} · Мест: ${grp.members_count}/${grp.capacity} (${grp.fill_percent}%)`}
                  rightBadge={{
                    label: grp.risk_label,
                    status: toneToBadgeStatus(grp.risk_tone),
                  }}
                  actionLabel="Открыть"
                  onAction={() => navigate(grp.action_url)}
                />
              ))
            ) : (
              <EmptyDashboardList message="Открытых наборов сейчас нет." />
            )
          ) : pagedDecisions.items.length > 0 ? (
            pagedDecisions.items.map((dec) => (
              <DashboardActionRow
                key={dec.id}
                leftBadge={{
                  label: dec.type_label,
                  status: toneToBadgeStatus(dec.tone),
                }}
                title={dec.title}
                subtitle={dec.subtitle}
                actionLabel={dec.action_label}
                onAction={() => navigate(dec.action_url)}
              />
            ))
          ) : (
            <EmptyDashboardList message="Исключений, требующих решения руководителя, нет." />
          )}
        </div>

        <DashboardPagination
          page={activePagination.currentPage}
          totalPages={activePagination.totalPages}
          shownCount={activePagination.items.length}
          totalItems={activePagination.totalItems}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

/**
 * Представление рабочего стола методиста (`methodist`).
 */
function MethodistDashboardView({
  data,
  onInspectKpi,
}: {
  data: MethodistDashboardPayload;
  onInspectKpi: (kpi: DashboardKpiItem) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"risk_groups" | "study_plans">("risk_groups");
  const [search, setSearch] = useState("");
  const [languageFilter, setLanguageFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [tab, search, languageFilter]);

  const languageOptions = useMemo(
    () => [
      { value: "all", label: "Все языки" },
      ...data.languages.map((lang) => ({
        value: String(lang.id),
        label: lang.name,
      })),
    ],
    [data.languages],
  );

  const filteredRiskGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.risk_groups.filter((grp) => {
      if (
        languageFilter !== "all" &&
        String(grp.language_id ?? "") !== languageFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        grp.code.toLowerCase().includes(q) ||
        grp.name.toLowerCase().includes(q) ||
        grp.teacher_name.toLowerCase().includes(q)
      );
    });
  }, [data.risk_groups, languageFilter, search]);

  const pagedRiskGroups = useMemo(
    () => paginateItems(filteredRiskGroups, page),
    [filteredRiskGroups, page],
  );
  const pagedStudyPlans = useMemo(
    () => paginateItems(data.study_plans, page),
    [data.study_plans, page],
  );
  const activePagination =
    tab === "risk_groups" ? pagedRiskGroups : pagedStudyPlans;

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} onInspect={onInspectKpi} />

      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <DashboardTabButton
              active={tab === "risk_groups"}
              label="Группы в зоне риска"
              count={data.risk_groups.length}
              onClick={() => setTab("risk_groups")}
            />
            <DashboardTabButton
              active={tab === "study_plans"}
              label="УМК в работе"
              count={data.study_plans.length}
              onClick={() => setTab("study_plans")}
            />
          </div>

          {tab === "risk_groups" && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="w-full sm:w-[240px]">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск по группе или преподавателю..."
                  leadingIcon={<Search className="size-4 text-[#718096]" />}
                />
              </div>
              <div className="w-full sm:w-[180px]">
                <Input
                  fieldType="select"
                  value={languageFilter}
                  options={languageOptions}
                  onChange={(e) => setLanguageFilter(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2.5">
          {tab === "risk_groups" ? (
            pagedRiskGroups.items.length > 0 ? (
              pagedRiskGroups.items.map((grp) => (
                <DashboardActionRow
                  key={grp.group_id}
                  title={`${grp.code} · Преподаватель: ${grp.teacher_name}`}
                  subtitle={`${grp.language_name} · УМК: ${grp.study_plan_name}`}
                  rightBadge={{
                    label: grp.reason_label,
                    status: toneToBadgeStatus(grp.tone),
                  }}
                  actionLabel="Открыть журнал"
                  onAction={() => navigate(grp.action_url)}
                />
              ))
            ) : (
              <EmptyDashboardList message="Групп в зоне риска не найдено." />
            )
          ) : pagedStudyPlans.items.length > 0 ? (
            pagedStudyPlans.items.map((plan) => (
              <DashboardActionRow
                key={plan.study_plan_id}
                title={`${plan.name} · [${plan.code}]`}
                subtitle={`${plan.language_name} · Уроков в плане: ${plan.lessons_count} · Активных групп: ${plan.groups_count}`}
                rightBadge={{
                  label: plan.status_label,
                  status: toneToBadgeStatus(plan.tone),
                }}
                actionLabel="Редактировать"
                onAction={() => navigate(plan.action_url)}
              />
            ))
          ) : (
            <EmptyDashboardList message="Учебные планы не найдены." />
          )}
        </div>

        <DashboardPagination
          page={activePagination.currentPage}
          totalPages={activePagination.totalPages}
          shownCount={activePagination.items.length}
          totalItems={activePagination.totalItems}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}

interface KpiDetailRow {
  id: string;
  title: string;
  subtitle: string;
  badge?: { label: string; status: StatusBadgeStatus };
  actionLabel?: string;
  actionUrl?: string;
}

/**
 * Формирует подробную расшифровку для модального окна выбранного KPI-дашборда.
 */
function buildKpiDetails(
  data: StaffDashboardResponse,
  kpi: DashboardKpiItem,
): { description: string; rows: KpiDetailRow[] } {
  if (data.role === "manager") {
    const mapCategory: Record<string, string> = {
      new_applications: "application",
      consent_risks: "consent",
      schedule_conflicts: "schedule",
      truants: "truancy",
      upcoming_graduation: "graduation",
    };
    const descriptions: Record<string, string> = {
      new_applications: "Заявки в статусах «Новая» и «В работе», ожидающие обработки администратором.",
      consent_risks: "Активные ученики без подписанных 63-ФЗ/152-ФЗ перед стартом группы или с заблокированным доступом.",
      schedule_conflicts: "Плановые занятия на ближайшие 7 дней, попадающие на ТО кабинета или пересечения по времени.",
      truants: "Активные ученики с 3 и более неуважительными пропусками подряд.",
      upcoming_graduation: "Группы, завершающиеся в ближайшие 14 дней, где есть ученики с долгами или неудами.",
    };
    const cat = mapCategory[kpi.key];
    return {
      description: descriptions[kpi.key] ?? kpi.subtitle,
      rows: data.notifications
        .filter((n) => n.category === cat)
        .map((n) => ({
          id: n.id,
          title: n.title,
          subtitle: n.subtitle,
          badge: {
            label: n.priority_label,
            status:
              n.priority === "critical"
                ? "error"
                : n.priority === "urgent"
                  ? "on_hold"
                  : "open_set",
          },
          actionLabel: n.action_label,
          actionUrl: n.action_url,
        })),
    };
  }

  if (data.role === "teacher") {
    if (kpi.key === "lessons_today") {
      return {
        description: "Все не отменённые занятия преподавателя на текущий день в хронологическом порядке.",
        rows: data.today_lessons.map((l) => ({
          id: `t-lesson-${l.schedule_id}`,
          title: `${l.time_range} · ${l.group_code}`,
          subtitle: `${l.classroom_name} · ${l.topic}`,
          badge: { label: l.status_label, status: toneToBadgeStatus(l.status_tone) },
          actionLabel: "В журнал",
          actionUrl: l.action_url,
        })),
      };
    }
    return {
      description: "Прошедшие и сегодняшние уроки за последние 14 дней, где не всем допущенным ученикам выставлены оценки.",
      rows: data.unfilled_journals.map((j) => ({
        id: `t-unfilled-${j.schedule_id}`,
        title: `${j.group_code} · ${j.date_label} (${j.time_range})`,
        subtitle: `Заполнено оценок: ${j.filled_count} из ${j.total_count}`,
        badge: {
          label: j.is_today ? "До 00:00" : "Просрочено",
          status: j.is_today ? "on_hold" : "error",
        },
        actionLabel: "В журнал",
        actionUrl: j.action_url,
      })),
    };
  }

  if (data.role === "admin") {
    if (kpi.key === "active_students") {
      return {
        description: "Список активных учеников, числящихся в действующих учебных группах.",
        rows: data.active_students.map((st) => ({
          id: `dir-st-${st.client_id}`,
          title: st.full_name,
          subtitle: `Группы: ${st.groups.join(", ")}`,
          badge: { label: "Активный", status: "active" as StatusBadgeStatus },
          actionLabel: "Открыть клиента",
          actionUrl: st.action_url,
        })),
      };
    }
    if (kpi.key === "classroom_load") {
      return {
        description: "Список активных групп с количеством учеников",
        rows: data.active_groups_fill.map((g) => ({
          id: `dir-grp-fill-${g.group_id}`,
          title: `${g.code} · ${g.name}`,
          subtitle: g.language_name,
          badge: {
            label: `${g.fill_percent}% (${g.members_count} из ${g.capacity})`,
            status: g.fill_percent >= 70 ? "active" : "on_hold",
          },
          actionLabel: "Открыть группу",
          actionUrl: g.action_url,
        })),
      };
    }
    return {
      description: "Заявки за последние 30 дней и их текущий статус обработки.",
      rows: data.conversion_applications.map((app) => ({
        id: `dir-app-${app.application_id}`,
        title: `Заявка #${app.application_id} · ${app.applicant_name}`,
        subtitle: `Группа: ${app.group_code}`,
        badge: {
          label: app.status_label,
          status: toneToBadgeStatus(app.tone),
        },
        actionLabel: "Открыть заявку",
        actionUrl: app.action_url,
      })),
    };
  }

  // methodist
  if (kpi.key === "study_plans_attention") {
    return {
      description: "Учебные планы, которые неактивны или содержат менее 4 уроков в программе.",
      rows: data.study_plans
        .filter((p) => p.needs_attention)
        .map((p) => ({
          id: `mp-${p.study_plan_id}`,
          title: `${p.name} · [${p.code}]`,
          subtitle: `${p.language_name} · Уроков: ${p.lessons_count} · Групп: ${p.groups_count}`,
          badge: { label: p.status_label, status: toneToBadgeStatus(p.tone) },
          actionLabel: "Редактировать",
          actionUrl: p.action_url,
        })),
    };
  }
  return {
    description: "Активные группы со средним баллом ниже 3.5 или долей неуважительных пропусков от 25%.",
    rows: data.risk_groups.map((g) => ({
      id: `mr-${g.group_id}`,
      title: `${g.code} · ${g.teacher_name}`,
      subtitle: `${g.language_name} · ${g.study_plan_name}`,
      badge: { label: g.reason_label, status: toneToBadgeStatus(g.tone) },
      actionLabel: "Открыть журнал",
      actionUrl: g.action_url,
    })),
  };
}

const KPI_MODAL_PAGE_SIZE = 5;

/**
 * Модальное окно с подробной расшифровкой показателя KPI и пагинацией.
 */
function KpiDetailsModal({
  data,
  kpi,
  onClose,
}: {
  data: StaffDashboardResponse;
  kpi: DashboardKpiItem | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const details = useMemo(
    () => (kpi ? buildKpiDetails(data, kpi) : null),
    [data, kpi],
  );

  useEffect(() => {
    setPage(1);
  }, [kpi?.key]);

  const totalRows = details?.rows.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / KPI_MODAL_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    if (!details) return [];
    const start = (currentPage - 1) * KPI_MODAL_PAGE_SIZE;
    return details.rows.slice(start, start + KPI_MODAL_PAGE_SIZE);
  }, [details, currentPage]);

  return (
    <Dialog open={Boolean(kpi)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[700px] rounded-[16px] border border-[#ebe8df] bg-white p-6">
        {kpi && details && (
          <>
            <DialogHeader className="space-y-2 text-left">
              <DialogTitle className="pr-6 text-[18px] font-semibold text-[#1a202c]">
                {kpi.title} ({totalRows})
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#718096]">
                {details.description}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 space-y-2.5">
              {pagedRows.length > 0 ? (
                pagedRows.map((row) => (
                  <DashboardActionRow
                    key={row.id}
                    title={row.title}
                    subtitle={row.subtitle}
                    rightBadge={row.badge}
                    actionLabel={row.actionLabel ?? "Открыть"}
                    onAction={() => {
                      onClose();
                      if (row.actionUrl) {
                        navigate(row.actionUrl);
                      }
                    }}
                  />
                ))
              ) : (
                <EmptyDashboardList message="Нет записей, требующих внимания по этому показателю." />
              )}
            </div>

            <DashboardPagination
              page={currentPage}
              totalPages={totalPages}
              shownCount={pagedRows.length}
              totalItems={totalRows}
              onPageChange={setPage}
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Главная страница рабочего стола сотрудника CRM, адаптируемая под роль пользователя.
 */
export function StaffDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["staff-dashboard"],
    queryFn: fetchStaffDashboard,
  });
  const [selectedKpi, setSelectedKpi] = useState<DashboardKpiItem | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-[24px] font-bold leading-[30px] text-[#1a202c]">
          Рабочий стол
        </h1>
      </div>

      {isLoading && (
        <div className="rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#718096]">
          Загрузка данных рабочего стола...
        </div>
      )}

      {isError && (
        <div className="flex flex-col items-center gap-3 rounded-[12px] border border-[#f5c2c7] bg-white p-8 text-center">
          <p className="text-[14px] text-[#b42318]">
            Не удалось загрузить данные рабочего стола.
          </p>
          <Button type="button" variant="secondary" onClick={() => void refetch()}>
            Повторить
          </Button>
        </div>
      )}

      {data?.role === "manager" && (
        <ManagerDashboardView data={data} onInspectKpi={setSelectedKpi} />
      )}
      {data?.role === "teacher" && (
        <TeacherDashboardView data={data} onInspectKpi={setSelectedKpi} />
      )}
      {data?.role === "admin" && (
        <DirectorDashboardView data={data} onInspectKpi={setSelectedKpi} />
      )}
      {data?.role === "methodist" && (
        <MethodistDashboardView data={data} onInspectKpi={setSelectedKpi} />
      )}

      {data && (
        <KpiDetailsModal
          data={data}
          kpi={selectedKpi}
          onClose={() => setSelectedKpi(null)}
        />
      )}
    </div>
  );
}
