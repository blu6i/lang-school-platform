import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Button,
  type DashboardKpiItem,
  type DashboardTone,
  type DirectorDashboardPayload,
  fetchStaffDashboard,
  Input,
  type ManagerDashboardPayload,
  type MethodistDashboardPayload,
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
function KpiGrid({ items }: { items: DashboardKpiItem[] }) {
  const colsClass =
    items.length <= 2
      ? "grid-cols-1 md:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";

  return (
    <div className={`grid gap-4 ${colsClass}`}>
      {items.map((kpi) => (
        <div
          key={kpi.key}
          className="rounded-[12px] border border-[#ebe8df] bg-white px-[25px] py-[21px]"
        >
          <p className="text-[13px] font-medium leading-[18px] text-[#718096]">
            {kpi.title}
          </p>
          <p className="mt-2 text-[28px] font-bold leading-[32px] text-[#1a202c]">
            {kpi.value}
          </p>
          <p className="mt-2 text-[12px] leading-[16px] text-[#718096]">
            {kpi.subtitle}
          </p>
        </div>
      ))}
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
          <p className="truncate text-[14px] font-medium text-[#1a202c]">
            {title}
          </p>
          <p className="mt-0.5 truncate text-[12px] text-[#718096]">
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

type ManagerCategoryFilter =
  | "all"
  | "application"
  | "consent"
  | "schedule"
  | "student_risk";

const MANAGER_CATEGORY_CHIPS: Array<{
  key: ManagerCategoryFilter;
  label: string;
}> = [
  { key: "all", label: "Все" },
  { key: "application", label: "Заявки" },
  { key: "consent", label: "Допуск (63/152-ФЗ)" },
  { key: "schedule", label: "Расписание" },
  { key: "student_risk", label: "Ученики и выпуск" },
];

/**
 * Представление рабочего стола администратора (`manager`).
 */
function ManagerDashboardView({ data }: { data: ManagerDashboardPayload }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"notifications" | "open_groups">("notifications");
  const [category, setCategory] = useState<ManagerCategoryFilter>("all");
  const [search, setSearch] = useState("");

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

  const priorityToStatus = (
    priority: "critical" | "urgent" | "planned",
  ): StatusBadgeStatus => {
    if (priority === "critical") return "error";
    if (priority === "urgent") return "on_hold";
    return "open_set";
  };

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} />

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
            filteredNotifications.length > 0 ? (
              filteredNotifications.map((item) => (
                <DashboardActionRow
                  key={item.id}
                  leftBadge={{
                    label: item.priority_label,
                    status: priorityToStatus(item.priority),
                  }}
                  title={item.title}
                  subtitle={item.subtitle}
                  rightBadge={{
                    label: item.status_label,
                    status: "no_background",
                  }}
                  actionLabel={item.action_label}
                  onAction={() => navigate(item.action_url)}
                />
              ))
            ) : (
              <EmptyDashboardList message="Нет уведомлений по выбранным фильтрам." />
            )
          ) : filteredOpenGroups.length > 0 ? (
            filteredOpenGroups.map((grp) => {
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
      </div>
    </div>
  );
}

/**
 * Представление рабочего стола преподавателя (`teacher`).
 */
function TeacherDashboardView({ data }: { data: TeacherDashboardPayload }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"today" | "unfilled">("today");

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} />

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
            data.today_lessons.length > 0 ? (
              data.today_lessons.map((lesson) => {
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
          ) : data.unfilled_journals.length > 0 ? (
            data.unfilled_journals.map((item) => (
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
      </div>
    </div>
  );
}

/**
 * Представление рабочего стола руководителя (`admin`).
 */
function DirectorDashboardView({ data }: { data: DirectorDashboardPayload }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"directions" | "open_groups" | "decisions">(
    "directions",
  );

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} />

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
            data.directions.length > 0 ? (
              data.directions.map((dir) => (
                <DashboardActionRow
                  key={dir.language_name}
                  title={`${dir.language_name} · ${dir.active_groups} активных групп`}
                  subtitle={`Учеников: ${dir.students_count} · Открыто наборов: ${dir.open_groups}`}
                  rightBadge={{
                    label: dir.status_label,
                    status: dir.fill_percent >= 75 ? "active" : "on_hold",
                  }}
                  actionLabel="К группам"
                  onAction={() => navigate("/groups")}
                />
              ))
            ) : (
              <EmptyDashboardList message="Нет активных направлений обучения." />
            )
          ) : tab === "open_groups" ? (
            data.open_groups.length > 0 ? (
              data.open_groups.map((grp) => (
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
          ) : data.decisions.length > 0 ? (
            data.decisions.map((dec) => (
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
      </div>
    </div>
  );
}

/**
 * Представление рабочего стола методиста (`methodist`).
 */
function MethodistDashboardView({ data }: { data: MethodistDashboardPayload }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"risk_groups" | "study_plans">("risk_groups");
  const [search, setSearch] = useState("");
  const [languageFilter, setLanguageFilter] = useState<string>("all");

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

  return (
    <div className="space-y-5">
      <KpiGrid items={data.kpis} />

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
            filteredRiskGroups.length > 0 ? (
              filteredRiskGroups.map((grp) => (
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
          ) : data.study_plans.length > 0 ? (
            data.study_plans.map((plan) => (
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
      </div>
    </div>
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

      {data?.role === "manager" && <ManagerDashboardView data={data} />}
      {data?.role === "teacher" && <TeacherDashboardView data={data} />}
      {data?.role === "admin" && <DirectorDashboardView data={data} />}
      {data?.role === "methodist" && <MethodistDashboardView data={data} />}
    </div>
  );
}
