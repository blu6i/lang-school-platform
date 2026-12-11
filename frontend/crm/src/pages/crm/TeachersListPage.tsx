import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Plus, RefreshCw } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  AnchoredDropdown,
  Button,
  changeTeacherStatus,
  type ChangeTeacherStatusPayload,
  ContactInfo,
  DataTable,
  type DataTableColumn,
  extractApiError,
  FilterChip,
  formatUserFullName,
  getTeachers,
  MultiSelectFilterField,
  RowActionsMenu,
  RowActionsTrigger,
  StatusBadge,
  TableFilterMenu,
  type TeacherListItem,
  type TeacherStatus,
  useAuth,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  TeacherQualificationsListModal,
  TeacherStatusModal,
} from "../../components/TeacherModals";

type TeacherStatusTab = "all" | TeacherStatus;

/**
 * Форматирует период отсутствия преподавателя между двумя ISO-датами в вид ДД.ММ.ГГГГ – ДД.ММ.ГГГГ.
 *
 * @param isoFrom Дата начала периода в формате ISO.
 * @param isoTo Дата окончания периода в формате ISO.
 */
function formatPeriodShort(isoFrom: string, isoTo: string): string {
  const from = new Date(isoFrom);
  const to = new Date(isoTo);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return "";
  return `${from.toLocaleDateString("ru-RU")} – ${to.toLocaleDateString("ru-RU")}`;
}

/** Страница реестра преподавателей с фильтрами по статусу, языкам и уровням квалификации. */
export function TeachersListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasRole } = useAuth();
  const isAdmin = hasRole(["admin"]);
  const { languages, levels } = useDictionaries();
  const languagesList = React.useMemo(() => languages.data ?? [], [languages.data]);
  const levelsList = React.useMemo(() => levels.data ?? [], [levels.data]);

  const [statusTab, setStatusTab] = React.useState<TeacherStatusTab>("all");
  const [search, setSearch] = React.useState("");
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [languageFilters, setLanguageFilters] = React.useState<string[]>([]);
  const [levelFilters, setLevelFilters] = React.useState<string[]>([]);

  const [statusModalTeacher, setStatusModalTeacher] =
    React.useState<TeacherListItem | null>(null);
  const [qualificationsModalTeacher, setQualificationsModalTeacher] =
    React.useState<TeacherListItem | null>(null);
  const [actionsMenu, setActionsMenu] = React.useState<{
    teacher: TeacherListItem;
    anchorEl: HTMLElement;
  } | null>(null);

  const teachersQuery = useQuery({
    queryKey: [
      "teachers",
      statusTab,
      search.trim(),
      languageFilters.join(","),
      levelFilters.join(","),
    ],
    queryFn: () =>
      getTeachers({
        status: statusTab,
        search: search.trim() || undefined,
        language: languageFilters.length ? languageFilters.join(",") : undefined,
        level: levelFilters.length ? levelFilters.join(",") : undefined,
        page_size: 100,
      }),
  });

  const invalidateTeachers = () => {
    void queryClient.invalidateQueries({ queryKey: ["teachers"] });
  };

  const statusMutation = useMutation({
    mutationFn: ({
      teacherId,
      payload,
    }: {
      teacherId: number;
      payload: ChangeTeacherStatusPayload;
    }) => changeTeacherStatus(teacherId, payload),
    onSuccess: () => {
      toast.success("Статус преподавателя обновлён.");
      setStatusModalTeacher(null);
      invalidateTeachers();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось изменить статус преподавателя."));
    },
  });

  const teachers = teachersQuery.data?.results ?? [];
  const counts = teachersQuery.data?.counts ?? {
    all: teachers.length,
    active: 0,
    vacation: 0,
    sick_leave: 0,
    archived: 0,
  };

  const languageOptions = React.useMemo(
    () =>
      languagesList
        .filter((l) => l.is_active !== false)
        .map((l) => ({ value: String(l.id), label: l.name })),
    [languagesList],
  );

  const levelOptions = React.useMemo(
    () =>
      levelsList
        .filter((l) => l.is_active !== false)
        .map((l) => ({ value: String(l.id), label: `${l.code} — ${l.name}` })),
    [levelsList],
  );

  const columns: DataTableColumn<TeacherListItem>[] = [
    {
      key: "full_name",
      header: "Преподаватель",
      render: (row) => (
        <Link
          to={`/teachers/${row.id}`}
          className="font-medium text-[var(--text-primary,#1a202c)] hover:text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          {row.full_name || formatUserFullName(row)}
        </Link>
      ),
    },
    {
      key: "contacts",
      header: "Контакты",
      render: (row) => (
        <ContactInfo phone={row.phone} email={row.email} />
      ),
    },
    {
      key: "qualifications",
      header: "Языковые компетенции",
      render: (row) => {
        if (row.qualifications.length === 0) {
          return (
            <span className="text-[var(--text-muted,#718096)]">Не указаны</span>
          );
        }
        const visible = row.qualifications.slice(0, 2);
        const restCount = row.qualifications.length - visible.length;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {visible.map((q) => (
              <span
                key={q.id}
                className="inline-flex h-[26px] items-center rounded-full border border-[#ebe8df] bg-[#faf9f5] px-2.5 text-[12px] font-medium text-[var(--text-primary,#1a202c)]"
              >
                {q.language_name} · {q.level_code}
              </span>
            ))}
            {restCount > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-[26px] px-2.5 text-[12px]"
                onClick={() => setQualificationsModalTeacher(row)}
              >
                +{restCount}
              </Button>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={row.status} />
          {row.active_unavailability && (
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {formatPeriodShort(
                row.active_unavailability.unavailable_from,
                row.active_unavailability.unavailable_to,
              )}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Действия",
      widthMode: "hug",
      align: "right",
      render: (row) => (
        <RowActionsTrigger
          onClick={(e) => {
            e.stopPropagation();
            setActionsMenu({
              teacher: row,
              anchorEl: e.currentTarget,
            });
          }}
        />
      ),
    },
  ];

  const filterChips = (
    <>
      {languageFilters.map((id) => {
        const lang = languagesList.find((l) => String(l.id) === id);
        return (
          <FilterChip
            key={`lang-${id}`}
            label="Язык"
            value={lang?.name ?? id}
            onRemove={() =>
              setLanguageFilters((prev) => prev.filter((item) => item !== id))
            }
          />
        );
      })}
      {levelFilters.map((id) => {
        const lvl = levelsList.find((l) => String(l.id) === id);
        return (
          <FilterChip
            key={`lvl-${id}`}
            label="Уровень"
            value={lvl?.code ?? id}
            onRemove={() =>
              setLevelFilters((prev) => prev.filter((item) => item !== id))
            }
          />
        );
      })}
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[24px] font-bold tracking-tight text-[#1a202c]">
          Преподавательский состав
        </h1>

        {isAdmin && (
          <Button onClick={() => navigate("/teachers/new")}>
            <Plus className="h-4 w-4" />
            Создать преподавателя
          </Button>
        )}
      </div>

      <DataTable<TeacherListItem>
        data={teachers}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все", count: counts.all },
          { id: "active", label: "Активные", count: counts.active },
          { id: "vacation", label: "В отпуске", count: counts.vacation },
          { id: "sick_leave", label: "На больничном", count: counts.sick_leave },
          { id: "archived", label: "В архиве", count: counts.archived },
        ]}
        activeTabId={statusTab}
        onTabChange={(tabId) => setStatusTab(tabId as TeacherStatusTab)}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Поиск по ФИО, телефону или email..."
        onFilterClick={() => setFilterOpen((prev) => !prev)}
        filterOpen={filterOpen}
        onFilterClose={() => setFilterOpen(false)}
        filterMenu={
          <TableFilterMenu
            onClose={() => setFilterOpen(false)}
            onReset={() => {
              setLanguageFilters([]);
              setLevelFilters([]);
            }}
            onApply={() => setFilterOpen(false)}
          >
            <MultiSelectFilterField
              label="Язык"
              placeholder="Все языки"
              selectAllLabel="Выбрать все языки"
              selectedValues={languageFilters}
              onChange={setLanguageFilters}
              options={languageOptions}
            />
            <MultiSelectFilterField
              label="Уровень"
              placeholder="Любой уровень"
              selectAllLabel="Выбрать все уровни"
              selectedValues={levelFilters}
              onChange={setLevelFilters}
              options={levelOptions}
            />
          </TableFilterMenu>
        }
        filterChips={
          languageFilters.length > 0 || levelFilters.length > 0
            ? filterChips
            : undefined
        }
        totalItems={teachers.length}
        emptyText={
          teachersQuery.isLoading
            ? "Загрузка преподавателей..."
            : "Преподаватели не найдены"
        }
      />

      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <RowActionsMenu
            title="Действия с преподавателем"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "open",
                label: "Открыть запись",
                icon: <Eye className="h-4 w-4" />,
                onClick: () => {
                  const target = actionsMenu.teacher;
                  setActionsMenu(null);
                  navigate(`/teachers/${target.id}`);
                },
              },
              ...(isAdmin
                ? [
                    {
                      id: "status",
                      label: "Изменить статус",
                      icon: <RefreshCw className="h-4 w-4" />,
                      onClick: () => {
                        const target = actionsMenu.teacher;
                        setActionsMenu(null);
                        setStatusModalTeacher(target);
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </AnchoredDropdown>

      <TeacherStatusModal
        open={Boolean(statusModalTeacher)}
        onOpenChange={(open) => {
          if (!open) setStatusModalTeacher(null);
        }}
        teacherName={statusModalTeacher?.full_name ?? ""}
        currentStatus={statusModalTeacher?.status ?? "active"}
        initialFrom={statusModalTeacher?.active_unavailability?.unavailable_from}
        initialTo={statusModalTeacher?.active_unavailability?.unavailable_to}
        initialDescription={statusModalTeacher?.active_unavailability?.description}
        isSubmitting={statusMutation.isPending}
        onSubmit={(payload) => {
          if (!statusModalTeacher) return;
          statusMutation.mutate({
            teacherId: statusModalTeacher.id,
            payload,
          });
        }}
      />

      <TeacherQualificationsListModal
        open={Boolean(qualificationsModalTeacher)}
        onOpenChange={(open) => {
          if (!open) setQualificationsModalTeacher(null);
        }}
        teacher={qualificationsModalTeacher}
      />
    </div>
  );
}
