import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Filter,
  GraduationCap,
  RotateCcw,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  AnchoredDropdown,
  Button,
  DataTable,
  type DataTableColumn,
  getScheduleCalendar,
  getScheduleDayLessons,
  getScheduleOccupancy,
  getTeachers,
  MultiSelectFilterField,
  OccupancyMatrixGrid,
  RowActionsMenu,
  RowActionsTrigger,
  ScheduleHeatmapCalendar,
  type ScheduleOverviewLesson,
  StatusBadge,
  TableFilterMenu,
  useAuth,
  useDebouncedValue,
  useDictionaries,
} from "@lang-school/shared";

import { ScheduleLessonInfoModal } from "../../components/ScheduleLessonInfoModal";

import {
  CancelLessonModal,
  type LessonActionTarget,
  RescheduleLessonModal,
  RestoreLessonModal,
} from "../../components/StudyGroupSchedulesTab";

type OverviewTab = "lessons" | "classrooms" | "teachers";
type DayStatusFilter =
  | "all"
  | "planned"
  | "in_progress"
  | "completed"
  | "canceled";

const MONTH_NAMES_NOMINATIVE = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

const MONTH_NAMES_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

/** Возвращает сегодняшнюю локальную дату в формате YYYY-MM-DD. */
function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Форматирует строку месяца YYYY-MM в заголовок на русском языке (например, «Апрель 2026»).
 *
 * @param monthIso Месяц в формате YYYY-MM.
 */
function formatMonthTitle(monthIso: string): string {
  const [y, m] = monthIso.split("-").map(Number);
  if (!y || !m) return monthIso;
  return `${MONTH_NAMES_NOMINATIVE[m - 1]} ${y}`;
}

/**
 * Форматирует ISO-дату в русскоязычную дату с месяцем в родительном падеже.
 *
 * @param isoDate Дата в формате YYYY-MM-DD.
 */
function formatDateGenitiveRu(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_NAMES_GENITIVE[m - 1]} ${y}`;
}

/**
 * Форматирует временной интервал между двумя ISO-метками в формат ЧЧ:ММ – ЧЧ:ММ.
 *
 * @param startIso Время начала интервала в формате ISO.
 * @param endIso Время окончания интервала в формате ISO.
 */
function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "—";
  const fmt = (dt: Date) =>
    dt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return `${fmt(s)} – ${fmt(e)}`;
}

/** Страница «Календарь и расписание» с тепловой картой месяца и вкладками занятости. */
export function ScheduleOverviewPage() {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const canManage = hasRole(["admin", "manager"]);
  const { classrooms, languages } = useDictionaries();

  const initialToday = React.useMemo(() => getTodayIso(), []);
  const [month, setMonth] = React.useState(initialToday.slice(0, 7));
  const [selectedDate, setSelectedDate] = React.useState(initialToday);
  const [activeTab, setActiveTab] = React.useState<OverviewTab>("lessons");

  // Состояния вкладки «Расписание уроков»
  const [statusFilter, setStatusFilter] =
    React.useState<DayStatusFilter>("all");
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebouncedValue(search, 250);

  const [filterOpen, setFilterOpen] = React.useState(false);
  const [teacherFilter, setTeacherFilter] = React.useState("");
  const [classroomFilter, setClassroomFilter] = React.useState("");
  const [languageFilter, setLanguageFilter] = React.useState("");
  const [draftTeacher, setDraftTeacher] = React.useState("");
  const [draftClassroom, setDraftClassroom] = React.useState("");
  const [draftLanguage, setDraftLanguage] = React.useState("");

  const [actionsMenu, setActionsMenu] = React.useState<{
    anchorEl: HTMLElement;
    lesson: ScheduleOverviewLesson;
  } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<{
    lesson: LessonActionTarget;
    groupId: number;
  } | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<{
    lesson: LessonActionTarget;
    groupId: number;
  } | null>(null);
  const [restoreTarget, setRestoreTarget] = React.useState<{
    lesson: LessonActionTarget;
    groupId: number;
  } | null>(null);
  const [infoLesson, setInfoLesson] =
    React.useState<ScheduleOverviewLesson | null>(null);

  // Состояния вкладок «Занятость аудиторий» и «Занятость преподавателей»
  const [occupancySearch, setOccupancySearch] = React.useState("");
  const [occupancyStatusFilters, setOccupancyStatusFilters] = React.useState<
    string[]
  >([]);
  const [draftOccupancyStatuses, setDraftOccupancyStatuses] = React.useState<
    string[]
  >([]);
  const [occupancyFilterAnchor, setOccupancyFilterAnchor] =
    React.useState<HTMLElement | null>(null);

  const calendarQuery = useQuery({
    queryKey: ["schedule-overview", "calendar", month],
    queryFn: () => getScheduleCalendar(month),
  });

  const occupancyQuery = useQuery({
    queryKey: ["schedule-overview", "occupancy", selectedDate],
    queryFn: () => getScheduleOccupancy(selectedDate),
    enabled: activeTab === "classrooms" || activeTab === "teachers",
  });

  const dayLessonsQuery = useQuery({
    queryKey: [
      "schedule-overview",
      "day",
      selectedDate,
      statusFilter,
      debouncedSearch,
      teacherFilter,
      classroomFilter,
      languageFilter,
    ],
    queryFn: () =>
      getScheduleDayLessons({
        date: selectedDate,
        status: statusFilter,
        search: debouncedSearch.trim() || undefined,
        teacher: teacherFilter ? Number(teacherFilter) : undefined,
        classroom: classroomFilter ? Number(classroomFilter) : undefined,
        language: languageFilter ? Number(languageFilter) : undefined,
      }),
    enabled: activeTab === "lessons",
  });

  const teachersQuery = useQuery({
    queryKey: ["teachers", "active-for-schedule-filter"],
    queryFn: () => getTeachers({ status: "active", page_size: 100 }),
    enabled: canManage,
  });

  const handleMonthChange = (nextMonth: string) => {
    setMonth(nextMonth);
    if (!selectedDate.startsWith(nextMonth)) {
      setSelectedDate(`${nextMonth}-01`);
    }
  };

  const dayCounts = dayLessonsQuery.data?.counts ?? {
    all: 0,
    planned: 0,
    in_progress: 0,
    completed: 0,
    canceled: 0,
  };
  const lessons = dayLessonsQuery.data?.results ?? [];

  const lessonsColumns: DataTableColumn<ScheduleOverviewLesson>[] = [
    {
      key: "time",
      header: "Время",
      render: (row) => (
        <span className="whitespace-nowrap text-[13px] font-medium text-[#1a202c]">
          {formatTimeRange(row.scheduled_start_at, row.scheduled_end_at)}
        </span>
      ),
    },
    {
      key: "group",
      header: "Учебная группа",
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <Link
              to={`/groups/${row.group_id}`}
              className="text-[13px] font-semibold text-[#2d5a4c] hover:underline"
            >
              {row.group_code || row.group_name}
            </Link>
            {row.is_order_violated && (
              <span title="Нарушен порядок уроков">
                <AlertTriangle className="size-3.5 text-[#b7791f]" />
              </span>
            )}
          </div>
          <span className="text-[12px] text-[#718096]">
            {row.language_name || "—"}
          </span>
        </div>
      ),
    },
    {
      key: "teacher",
      header: "Преподаватель",
      render: (row) =>
        row.teacher_id ? (
          <Link
            to={`/teachers/${row.teacher_id}`}
            className="text-[13px] font-medium text-[#1a202c] hover:text-[#2d5a4c] hover:underline"
          >
            {row.teacher_name || "—"}
          </Link>
        ) : (
          <span className="text-[13px] text-[#718096]">—</span>
        ),
    },
    {
      key: "classroom",
      header: "Аудитория",
      render: (row) =>
        row.classroom_id ? (
          <Link
            to={`/classrooms/${row.classroom_id}`}
            className="text-[13px] font-medium text-[#2d5a4c] hover:underline"
          >
            {row.classroom_name || "—"}
          </Link>
        ) : (
          <span className="text-[13px] text-[#718096]">—</span>
        ),
    },
    {
      key: "status",
      header: "Статус урока",
      render: (row) => {
        if (row.effective_status === "completed") {
          return <StatusBadge status="active" label="Проведён" />;
        }
        if (row.effective_status === "in_progress") {
          return (
            <StatusBadge
              status="draft"
              showLeadingIcon={false}
              label="Идёт сейчас"
            />
          );
        }
        if (row.effective_status === "canceled") {
          return (
            <StatusBadge
              status="archived"
              showLeadingIcon={false}
              label="Отменён"
            />
          );
        }
        return (
          <StatusBadge
            status="open_set"
            showLeadingIcon={false}
            label={row.is_rescheduled ? "Перенесён" : "Запланирован"}
          />
        );
      },
    },
    {
      key: "attendance",
      header: "Отметка явки",
      render: (row) => {
        const total = row.attendance_total ?? row.enrolled_count;
        const present = row.attendance_present ?? 0;
        const marked = row.attendance_marked ?? 0;
        if (total <= 0 || marked <= 0) {
          return <span className="text-[13px] text-[#718096]">—</span>;
        }
        const pct = row.attendance_percent ?? Math.round((present / total) * 100);
        return (
          <span className="whitespace-nowrap text-[13px] font-medium text-[#1a202c]">
            {present}/{total} ({pct}%)
          </span>
        );
      },
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            align: "right" as const,
            render: (row: ScheduleOverviewLesson) => (
              <RowActionsTrigger
                aria-label="Действия с уроком"
                onClick={(e) =>
                  setActionsMenu({ anchorEl: e.currentTarget, lesson: row })
                }
              />
            ),
          },
        ]
      : []),
  ];

  const filteredOccupancyLessons = React.useMemo(() => {
    const all = occupancyQuery.data?.lessons ?? [];
    if (occupancyStatusFilters.length === 0) return all;
    return all.filter((l) => {
      if (
        occupancyStatusFilters.includes("rescheduled") &&
        l.is_rescheduled &&
        l.effective_status !== "canceled"
      ) {
        return true;
      }
      return occupancyStatusFilters.includes(l.effective_status);
    });
  }, [occupancyQuery.data?.lessons, occupancyStatusFilters]);

  const filteredClassroomRows = React.useMemo(() => {
    const q = occupancySearch.trim().toLowerCase();
    return (occupancyQuery.data?.classrooms ?? [])
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .map((c) => ({
        id: c.id,
        title: c.name,
        badge: `${c.capacity} мест`,
      }));
  }, [occupancyQuery.data?.classrooms, occupancySearch]);

  const filteredTeacherRows = React.useMemo(() => {
    const q = occupancySearch.trim().toLowerCase();
    return (occupancyQuery.data?.teachers ?? [])
      .filter((t) => !q || t.full_name.toLowerCase().includes(q))
      .map((t) => ({
        id: t.id,
        title: t.full_name,
      }));
  }, [occupancyQuery.data?.teachers, occupancySearch]);

  const tabs: { id: OverviewTab; label: string }[] = canManage
    ? [
        { id: "lessons", label: "Расписание уроков" },
        { id: "classrooms", label: "Занятость аудиторий" },
        { id: "teachers", label: "Занятость преподавателей" },
      ]
    : [
        { id: "lessons", label: "Расписание уроков" },
        { id: "teachers", label: "Моя занятость" },
      ];

  return (
    <section className="space-y-5">
      {/* Заголовок страницы */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[28px] font-bold tracking-[-0.02em] text-[#1a202c]">
            Календарь и расписание
          </h1>
          <span className="rounded-full border border-[#ebe8df] bg-white px-3 py-1 text-[13px] font-medium text-[#718096]">
            {formatMonthTitle(month)}
          </span>
        </div>
      </div>

      {/* Тепловой календарь */}
      <ScheduleHeatmapCalendar
        month={month}
        selectedDate={selectedDate}
        days={calendarQuery.data?.days ?? []}
        maxLessonsCount={calendarQuery.data?.max_lessons_count ?? 0}
        isLoading={calendarQuery.isFetching}
        onMonthChange={handleMonthChange}
        onSelectDate={setSelectedDate}
      />

      {/* Переключатель вкладок */}
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={
                active
                  ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-4 py-2 text-[13px] font-semibold text-white"
                  : "cursor-pointer rounded-[8px] border border-[#ebe8df] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568] hover:bg-[#faf9f5]"
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Вкладка 1: Таблица уроков (421:7031) */}
      {activeTab === "lessons" && (
        <DataTable<ScheduleOverviewLesson>
          data={lessons}
          columns={lessonsColumns}
          getRowKey={(row) => String(row.id)}
          totalItems={lessons.length}
          emptyText={
            dayLessonsQuery.isLoading
              ? "Загрузка расписания..."
              : "На выбранную дату занятий не найдено."
          }
          headerTitle={
            <span className="text-[16px] font-semibold text-[#1a202c]">
              Занятия на {formatDateGenitiveRu(selectedDate)} ({dayCounts.all})
            </span>
          }
          tabs={[
            { id: "all", label: "Все", count: dayCounts.all },
            { id: "planned", label: "Запланированы", count: dayCounts.planned },
            {
              id: "in_progress",
              label: "В процессе",
              count: dayCounts.in_progress,
            },
            { id: "completed", label: "Проведены", count: dayCounts.completed },
            { id: "canceled", label: "Отменены", count: dayCounts.canceled },
          ]}
          activeTabId={statusFilter}
          onTabChange={(id) => setStatusFilter(id as DayStatusFilter)}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Поиск по группе..."
          filterOpen={filterOpen}
          onFilterClick={() => {
            setDraftTeacher(teacherFilter);
            setDraftClassroom(classroomFilter);
            setDraftLanguage(languageFilter);
            setFilterOpen((prev) => !prev);
          }}
          onFilterClose={() => setFilterOpen(false)}
          filterMenu={
            <TableFilterMenu
              title="Фильтры уроков"
              onClose={() => setFilterOpen(false)}
              onReset={() => {
                setDraftTeacher("");
                setDraftClassroom("");
                setDraftLanguage("");
                setTeacherFilter("");
                setClassroomFilter("");
                setLanguageFilter("");
                setFilterOpen(false);
              }}
              onApply={() => {
                setTeacherFilter(draftTeacher);
                setClassroomFilter(draftClassroom);
                setLanguageFilter(draftLanguage);
                setFilterOpen(false);
              }}
            >
              {canManage && (
                <MultiSelectFilterField
                  label="Преподаватель"
                  selectAllLabel="Все преподаватели"
                  selectedValues={draftTeacher ? [draftTeacher] : []}
                  onChange={(vals) =>
                    setDraftTeacher(vals[vals.length - 1] ?? "")
                  }
                  placeholder="Все преподаватели"
                  options={(teachersQuery.data?.results ?? []).map((t) => ({
                    value: String(t.id),
                    label:
                      t.full_name ||
                      [t.last_name, t.first_name, t.middle_name]
                        .filter(Boolean)
                        .join(" "),
                  }))}
                />
              )}
              <MultiSelectFilterField
                label="Аудитория"
                selectAllLabel="Все аудитории"
                selectedValues={draftClassroom ? [draftClassroom] : []}
                onChange={(vals) =>
                  setDraftClassroom(vals[vals.length - 1] ?? "")
                }
                placeholder="Все аудитории"
                options={(classrooms.data ?? [])
                  .filter((c) => c.is_active)
                  .map((c) => ({ value: String(c.id), label: c.name }))}
              />
              <MultiSelectFilterField
                label="Язык"
                selectAllLabel="Все языки"
                selectedValues={draftLanguage ? [draftLanguage] : []}
                onChange={(vals) =>
                  setDraftLanguage(vals[vals.length - 1] ?? "")
                }
                placeholder="Все языки"
                options={(languages.data ?? []).map((l) => ({
                  value: String(l.id),
                  label: l.name,
                }))}
              />
            </TableFilterMenu>
          }
        />
      )}

      {/* Вкладки 2 и 3: Сетки занятости (421:7440) */}
      {(activeTab === "classrooms" || activeTab === "teachers") && (
        <div className="space-y-4 rounded-[12px] border border-[#ebe8df] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold text-[#1a202c]">
              {activeTab === "classrooms"
                ? `Занятость аудиторий на ${formatDateGenitiveRu(selectedDate)}`
                : canManage
                  ? `Занятость преподавателей на ${formatDateGenitiveRu(selectedDate)}`
                  : `Моя занятость на ${formatDateGenitiveRu(selectedDate)}`}
            </h2>

            <div className="flex flex-wrap items-center gap-2.5">
              {(activeTab === "classrooms" || canManage) && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#718096]" />
                  <input
                    type="text"
                    value={occupancySearch}
                    onChange={(e) => setOccupancySearch(e.target.value)}
                    placeholder={
                      activeTab === "classrooms"
                        ? "Поиск по номеру аудитории..."
                        : "Поиск по ФИО преподавателя..."
                    }
                    className="h-[38px] w-[250px] rounded-[8px] border border-[#d9d5ca] bg-white pl-9 pr-3 text-[13px] text-[#1a202c] placeholder:text-[#9ca3af] focus:border-[#2d5a4c] focus:outline-none"
                  />
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                onClick={(e) => {
                  setDraftOccupancyStatuses(occupancyStatusFilters);
                  setOccupancyFilterAnchor(e.currentTarget);
                }}
                className="gap-1.5"
              >
                <Filter className="size-4" />
                <span>
                  Фильтры
                  {occupancyStatusFilters.length > 0
                    ? ` (${occupancyStatusFilters.length})`
                    : ""}
                </span>
              </Button>
            </div>
          </div>

          {occupancyQuery.isLoading ? (
            <div className="rounded-[12px] border border-[#ebe8df] bg-[#faf9f5] p-8 text-center text-[14px] text-[#718096]">
              Загрузка сетки занятости...
            </div>
          ) : activeTab === "classrooms" ? (
            <OccupancyMatrixGrid
              rowHeaderLabel="Аудитория"
              rows={filteredClassroomRows}
              bellSlots={occupancyQuery.data?.bell_slots ?? []}
              lessons={filteredOccupancyLessons}
              matchBy="classroom"
              cellSecondaryField="teacher"
              emptyMessage="Аудитории не найдены."
              onLessonClick={(lesson) => setInfoLesson(lesson)}
            />
          ) : (
            <OccupancyMatrixGrid
              rowHeaderLabel="Преподаватель"
              rows={filteredTeacherRows}
              bellSlots={occupancyQuery.data?.bell_slots ?? []}
              lessons={filteredOccupancyLessons}
              matchBy="teacher"
              cellSecondaryField="classroom"
              emptyMessage="Преподаватели не найдены."
              onLessonClick={(lesson) => setInfoLesson(lesson)}
            />
          )}

          <AnchoredDropdown
            open={Boolean(occupancyFilterAnchor)}
            anchorEl={occupancyFilterAnchor}
            onClose={() => setOccupancyFilterAnchor(null)}
            align="right"
          >
            <TableFilterMenu
              title="Фильтры занятости"
              onClose={() => setOccupancyFilterAnchor(null)}
              onReset={() => {
                setDraftOccupancyStatuses([]);
                setOccupancyStatusFilters([]);
                setOccupancyFilterAnchor(null);
              }}
              onApply={() => {
                setOccupancyStatusFilters(draftOccupancyStatuses);
                setOccupancyFilterAnchor(null);
              }}
            >
              <MultiSelectFilterField
                label="Статус урока"
                placeholder="Все статусы"
                selectAllLabel="Выбрать все статусы"
                selectedValues={draftOccupancyStatuses}
                onChange={setDraftOccupancyStatuses}
                options={[
                  { value: "planned", label: "Запланирован" },
                  { value: "in_progress", label: "Идёт" },
                  { value: "completed", label: "Проведён" },
                  { value: "canceled", label: "Отменён" },
                  { value: "rescheduled", label: "Перенесён" },
                ]}
              />
            </TableFilterMenu>
          </AnchoredDropdown>
        </div>
      )}

      {/* Меню действий строки */}
      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <RowActionsMenu
            title="Действия с уроком"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "group",
                label: "Перейти к группе",
                icon: <Users className="size-4" />,
                onClick: () => {
                  const gid = actionsMenu.lesson.group_id;
                  setActionsMenu(null);
                  navigate(`/groups/${gid}`);
                },
              },
              ...(actionsMenu.lesson.teacher_id
                ? [
                    {
                      id: "teacher",
                      label: "Перейти к преподавателю",
                      icon: <GraduationCap className="size-4" />,
                      onClick: () => {
                        const tid = actionsMenu.lesson.teacher_id;
                        setActionsMenu(null);
                        navigate(`/teachers/${tid}`);
                      },
                    },
                  ]
                : []),
              ...(actionsMenu.lesson.classroom_id
                ? [
                    {
                      id: "classroom",
                      label: "Перейти к кабинету",
                      icon: <Building2 className="size-4" />,
                      onClick: () => {
                        const cid = actionsMenu.lesson.classroom_id;
                        setActionsMenu(null);
                        navigate(`/classrooms/${cid}`);
                      },
                    },
                  ]
                : []),
              ...(canManage &&
              !actionsMenu.lesson.group_archived &&
              actionsMenu.lesson.status === "planned"
                ? [
                    {
                      id: "reschedule",
                      label: "Перенести урок",
                      icon: <CalendarClock className="size-4" />,
                      onClick: () => {
                        const target = actionsMenu.lesson;
                        setActionsMenu(null);
                        setRescheduleTarget({
                          lesson: target,
                          groupId: target.group_id,
                        });
                      },
                    },
                    {
                      id: "cancel",
                      label: "Отменить урок",
                      icon: <XCircle className="size-4" />,
                      variant: "danger" as const,
                      onClick: () => {
                        const target = actionsMenu.lesson;
                        setActionsMenu(null);
                        setCancelTarget({
                          lesson: target,
                          groupId: target.group_id,
                        });
                      },
                    },
                  ]
                : []),
              ...(canManage &&
              !actionsMenu.lesson.group_archived &&
              actionsMenu.lesson.status === "canceled"
                ? [
                    {
                      id: "restore",
                      label: "Восстановить урок",
                      icon: <RotateCcw className="size-4" />,
                      onClick: () => {
                        const target = actionsMenu.lesson;
                        setActionsMenu(null);
                        setRestoreTarget({
                          lesson: target,
                          groupId: target.group_id,
                        });
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </AnchoredDropdown>

      <ScheduleLessonInfoModal
        open={Boolean(infoLesson)}
        onOpenChange={(open) => {
          if (!open) setInfoLesson(null);
        }}
        lesson={infoLesson}
        canManage={canManage}
        onCancelLesson={(lesson) =>
          setCancelTarget({ lesson, groupId: lesson.group_id })
        }
        onRescheduleLesson={(lesson) =>
          setRescheduleTarget({ lesson, groupId: lesson.group_id })
        }
        onRestoreLesson={(lesson) =>
          setRestoreTarget({ lesson, groupId: lesson.group_id })
        }
      />

      <RescheduleLessonModal
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        schedule={rescheduleTarget?.lesson ?? null}
        groupId={rescheduleTarget?.groupId ?? 0}
        onSuccess={() => {
          void dayLessonsQuery.refetch();
          void calendarQuery.refetch();
        }}
      />

      <CancelLessonModal
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        schedule={cancelTarget?.lesson ?? null}
        groupId={cancelTarget?.groupId ?? 0}
        onSuccess={() => {
          void dayLessonsQuery.refetch();
          void calendarQuery.refetch();
        }}
      />

      <RestoreLessonModal
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => {
          if (!open) setRestoreTarget(null);
        }}
        schedule={restoreTarget?.lesson ?? null}
        groupId={restoreTarget?.groupId ?? 0}
        onSuccess={() => {
          void dayLessonsQuery.refetch();
          void calendarQuery.refetch();
        }}
        onSwitchToReschedule={(lesson) =>
          setRescheduleTarget({
            lesson,
            groupId: restoreTarget?.groupId ?? 0,
          })
        }
      />
    </section>
  );
}
