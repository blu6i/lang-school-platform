import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Eye, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  AnchoredDropdown,
  archiveStudyGroup,
  Button,
  DataTable,
  type DataTableColumn,
  extractApiError,
  FilterChip,
  getStudyGroupDetail,
  getStudyGroups,
  MultiSelectFilterField,
  RowActionsMenu,
  RowActionsTrigger,
  StatusBadge,
  type StatusBadgeStatus,
  type StudyGroupDetail,
  type StudyGroupItem,
  TableFilterMenu,
  useAuth,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import { GroupArchiveModal } from "../../components/StudyGroupModals";

type GroupStatusTab = "all" | "active" | "open_set" | "archived";

/** Страница управления учебными группами с фильтрами по языку, уровню и статусу. */
export function GroupsManagementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasRole } = useAuth();
  const { languages, levels, ageCategories } = useDictionaries();
  const languagesList = React.useMemo(() => languages.data ?? [], [languages.data]);
  const levelsList = React.useMemo(() => levels.data ?? [], [levels.data]);
  const ageList = React.useMemo(() => ageCategories.data ?? [], [ageCategories.data]);

  const canManage = hasRole(["admin", "manager"]);

  const [statusTab, setStatusTab] = React.useState<GroupStatusTab>("all");
  const [search, setSearch] = React.useState("");
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [languageFilters, setLanguageFilters] = React.useState<string[]>([]);
  const [levelFilters, setLevelFilters] = React.useState<string[]>([]);
  const [ageFilters, setAgeFilters] = React.useState<string[]>([]);

  const [actionsMenu, setActionsMenu] = React.useState<{
    group: StudyGroupItem;
    anchorEl: HTMLElement;
  } | null>(null);
  const [archiveGroup, setArchiveGroup] = React.useState<StudyGroupDetail | null>(
    null,
  );

  const groupsQuery = useQuery({
    queryKey: [
      "study-groups",
      statusTab,
      search.trim(),
      languageFilters.join(","),
      levelFilters.join(","),
      ageFilters.join(","),
    ],
    queryFn: () =>
      getStudyGroups({
        status: statusTab,
        search: search.trim() || undefined,
        language: languageFilters.length ? languageFilters.join(",") : undefined,
        level: levelFilters.length ? levelFilters.join(",") : undefined,
        age_category: ageFilters.length ? ageFilters.join(",") : undefined,
        page_size: 100,
      }),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: number) => archiveStudyGroup(id),
    onSuccess: () => {
      toast.success("Учебная группа перенесена в архив.");
      setArchiveGroup(null);
      void queryClient.invalidateQueries({ queryKey: ["study-groups"] });
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось архивировать группу."));
    },
  });

  const handleOpenArchiveModal = async (group: StudyGroupItem) => {
    try {
      const detail = await getStudyGroupDetail(group.id);
      setArchiveGroup(detail);
    } catch (err) {
      toast.error(extractApiError(err, "Не удалось загрузить данные группы."));
    }
  };

  const groups = groupsQuery.data?.results ?? [];
  const counts = groupsQuery.data?.counts ?? {
    all: groups.length,
    active: 0,
    open_set: 0,
    archived: 0,
  };

  const columns: DataTableColumn<StudyGroupItem>[] = [
    {
      key: "code",
      header: "Код группы",
      render: (row) => (
        <Link
          to={`/groups/${row.id}`}
          className="font-medium text-[var(--text-primary,#1a202c)] hover:text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          {row.code || row.name}
        </Link>
      ),
    },
    {
      key: "language_level",
      header: "Язык и ступень",
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-[var(--text-primary,#1a202c)]">
            {row.language_name || "—"}
          </span>
          <span className="text-[12px] text-[var(--text-muted,#718096)]">
            {row.level_name || row.level_code || "—"}
          </span>
        </div>
      ),
    },
    {
      key: "age",
      header: "Возраст",
      render: (row) => (
        <span className="inline-flex items-center rounded-full border border-[#ebe8df] bg-[#faf9f5] px-2.5 py-0.5 text-[12px] font-medium text-[var(--text-primary,#1a202c)]">
          {row.age_category || row.age_category_name || "—"}
        </span>
      ),
    },
    {
      key: "capacity",
      header: "Наполнение",
      render: (row) => (
        <span className="font-medium text-[var(--text-primary,#1a202c)]">
          {row.enrolled_count} / {row.capacity} мест
        </span>
      ),
    },
    {
      key: "teacher_classroom",
      header: "Преподаватель / ауд.",
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-[var(--text-primary,#1a202c)]">
            {row.teacher_name || "Не назначен"}
          </span>
          <span className="text-[12px] text-[var(--text-muted,#718096)]">
            {row.classroom_name || "Аудитория не указана"}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => (
        <StatusBadge
          status={row.lifecycle_status as StatusBadgeStatus}
          label={
            row.lifecycle_status === "active"
              ? "В работе"
              : row.lifecycle_status === "open_set"
                ? "Набор открыт"
                : "В архиве"
          }
        />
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
              group: row,
              anchorEl: e.currentTarget,
            });
          }}
        />
      ),
    },
  ];

  const filterChips =
    languageFilters.length > 0 ||
    levelFilters.length > 0 ||
    ageFilters.length > 0 ? (
      <>
        {languageFilters.map((id) => {
          const item = languagesList.find((l) => String(l.id) === id);
          return (
            <FilterChip
              key={`lang-${id}`}
              label="Язык"
              value={item?.name ?? id}
              onRemove={() =>
                setLanguageFilters((prev) => prev.filter((v) => v !== id))
              }
            />
          );
        })}
        {levelFilters.map((id) => {
          const item = levelsList.find((l) => String(l.id) === id);
          return (
            <FilterChip
              key={`lvl-${id}`}
              label="Уровень"
              value={item?.code ?? id}
              onRemove={() =>
                setLevelFilters((prev) => prev.filter((v) => v !== id))
              }
            />
          );
        })}
        {ageFilters.map((id) => {
          const item = ageList.find((a) => String(a.id) === id);
          return (
            <FilterChip
              key={`age-${id}`}
              label="Возраст"
              value={
                item ? `${item.age_from}–${item.age_to} лет` : id
              }
              onRemove={() =>
                setAgeFilters((prev) => prev.filter((v) => v !== id))
              }
            />
          );
        })}
      </>
    ) : undefined;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[24px] font-bold tracking-tight text-[#1a202c]">
          Учебные группы
        </h1>
        {canManage && (
          <Button onClick={() => navigate("/groups/new")}>
            <Plus className="h-4 w-4" />
            Создать группу
          </Button>
        )}
      </div>

      <DataTable<StudyGroupItem>
        data={groups}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все группы", count: counts.all },
          { id: "active", label: "В работе", count: counts.active },
          { id: "open_set", label: "Набор открыт", count: counts.open_set },
          { id: "archived", label: "В архиве", count: counts.archived },
        ]}
        activeTabId={statusTab}
        onTabChange={(id) => setStatusTab(id as GroupStatusTab)}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Поиск по коду группы..."
        onFilterClick={() => setFilterOpen((prev) => !prev)}
        filterOpen={filterOpen}
        onFilterClose={() => setFilterOpen(false)}
        filterMenu={
          <TableFilterMenu
            onClose={() => setFilterOpen(false)}
            onReset={() => {
              setLanguageFilters([]);
              setLevelFilters([]);
              setAgeFilters([]);
            }}
            onApply={() => setFilterOpen(false)}
          >
            <MultiSelectFilterField
              label="Язык"
              placeholder="Все"
              selectAllLabel="Выбрать все языки"
              selectedValues={languageFilters}
              onChange={setLanguageFilters}
              options={languagesList
                .filter((l) => l.is_active !== false)
                .map((l) => ({ value: String(l.id), label: l.name }))}
            />
            <MultiSelectFilterField
              label="Уровень"
              placeholder="Все"
              selectAllLabel="Выбрать все уровни"
              selectedValues={levelFilters}
              onChange={setLevelFilters}
              options={levelsList
                .filter((l) => l.is_active !== false)
                .map((l) => ({
                  value: String(l.id),
                  label: `${l.code} — ${l.name}`,
                }))}
            />
            <MultiSelectFilterField
              label="Возраст"
              placeholder="Все"
              selectAllLabel="Выбрать все категории"
              selectedValues={ageFilters}
              onChange={setAgeFilters}
              options={ageList
                .filter((a) => a.is_active !== false)
                .map((a) => ({
                  value: String(a.id),
                  label: `${a.name} (${a.age_from}–${a.age_to} лет)`,
                }))}
            />
          </TableFilterMenu>
        }
        filterChips={filterChips}
        totalItems={groups.length}
        emptyText={
          groupsQuery.isLoading
            ? "Загрузка учебных групп..."
            : "Учебные группы не найдены."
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
            title="Действия с группой"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "open",
                label: "Открыть запись",
                icon: <Eye className="h-4 w-4" />,
                onClick: () => {
                  const id = actionsMenu.group.id;
                  setActionsMenu(null);
                  navigate(`/groups/${id}`);
                },
              },
              ...(canManage && actionsMenu.group.lifecycle_status !== "archived"
                ? [
                    {
                      id: "archive",
                      label: "Архивировать",
                      icon: <Archive className="h-4 w-4" />,
                      variant: "danger" as const,
                      onClick: () => {
                        const target = actionsMenu.group;
                        setActionsMenu(null);
                        void handleOpenArchiveModal(target);
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </AnchoredDropdown>

      {archiveGroup && (
        <GroupArchiveModal
          open
          onOpenChange={(open) => {
            if (!open) setArchiveGroup(null);
          }}
          group={archiveGroup}
          loading={archiveMutation.isPending}
          onConfirm={() => archiveMutation.mutate(archiveGroup.id)}
        />
      )}
    </section>
  );
}
