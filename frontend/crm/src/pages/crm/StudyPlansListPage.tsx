import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Copy, Eye, Menu, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  AnchoredDropdown,
  archiveStudyPlan,
  Button,
  copyStudyPlan,
  DataTable,
  type DataTableColumn,
  extractApiError,
  FilterChip,
  getStudyPlans,
  RowActionsMenu,
  StatusBadge,
  type StudyPlanListItem,
  type StudyPlanStatusTab,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  StudyPlanArchiveModal,
  StudyPlanCopyModal,
  StudyPlanFiltersDropdown,
} from "../../components/StudyPlanModals";

const PAGE_SIZE = 20;

function formatLessonsCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} уроков`;
  if (mod10 === 1) return `${count} урок`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} урока`;
  return `${count} уроков`;
}

export function StudyPlansListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { languages, levels, ageCategories } = useDictionaries();

  const [statusTab, setStatusTab] = React.useState<StudyPlanStatusTab>("all");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [languageIds, setLanguageIds] = React.useState<string[]>([]);
  const [levelIds, setLevelIds] = React.useState<string[]>([]);
  const [ageCategoryIds, setAgeCategoryIds] = React.useState<string[]>([]);

  const [archiveTarget, setArchiveTarget] =
    React.useState<StudyPlanListItem | null>(null);
  const [copyTarget, setCopyTarget] = React.useState<StudyPlanListItem | null>(
    null,
  );
  const [actionsMenu, setActionsMenu] = React.useState<{
    plan: StudyPlanListItem;
    anchorEl: HTMLElement;
  } | null>(null);

  const studyPlansQuery = useQuery({
    queryKey: [
      "education",
      "study-plans",
      { statusTab, search, page, languageIds, levelIds, ageCategoryIds },
    ],
    queryFn: () =>
      getStudyPlans({
        page,
        status: statusTab,
        search: search.trim() || undefined,
        language: languageIds.length ? languageIds.join(",") : undefined,
        level: levelIds.length ? levelIds.join(",") : undefined,
        age_category: ageCategoryIds.length
          ? ageCategoryIds.join(",")
          : undefined,
      }),
  });

  const invalidatePlans = () => {
    void queryClient.invalidateQueries({
      queryKey: ["education", "study-plans"],
    });
  };

  const archiveMutation = useMutation({
    mutationFn: (id: number) => archiveStudyPlan(id),
    onSuccess: () => {
      toast.success("Учебный план перенесён в архив.");
      setArchiveTarget(null);
      invalidatePlans();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось архивировать учебный план."),
      );
    },
  });

  const copyMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: { name: string; code: string };
    }) => copyStudyPlan(id, payload),
    onSuccess: (created) => {
      toast.success("Копия учебного плана создана.");
      setCopyTarget(null);
      invalidatePlans();
      navigate(`/study-plans/${created.id}`);
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось создать копию учебного плана."),
      );
    },
  });

  const languageList = languages.data ?? [];
  const levelList = levels.data ?? [];
  const ageCategoryList = ageCategories.data ?? [];

  const selectedLanguageLabel = (() => {
    if (languageIds.length === 0) return "Все";
    const names = languageList
      .filter((item) => languageIds.includes(String(item.id)))
      .map((item) => item.name);
    return names.length ? names.join(", ") : "Все";
  })();
  const selectedLevelLabel = (() => {
    if (levelIds.length === 0) return "Все";
    const names = levelList
      .filter((item) => levelIds.includes(String(item.id)))
      .map((item) => `${item.name} (${item.code})`);
    return names.length ? names.join(", ") : "Все";
  })();
  const selectedAgeLabel = (() => {
    if (ageCategoryIds.length === 0) return "Все";
    const names = ageCategoryList
      .filter((item) => ageCategoryIds.includes(String(item.id)))
      .map((item) => `${item.name} (${item.age_from}–${item.age_to})`);
    return names.length ? names.join(", ") : "Все";
  })();

  const items = studyPlansQuery.data?.results ?? [];
  const totalItems = studyPlansQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const counts = studyPlansQuery.data?.counts ?? {
    all: 0,
    active: 0,
    archived: 0,
  };

  const columns: DataTableColumn<StudyPlanListItem>[] = [
    {
      key: "name",
      header: "Название и артикул",
      widthMode: "fill",
      render: (row) => (
        <div className="flex flex-col gap-0.5 min-w-0">
          <Link
            to={`/study-plans/${row.id}`}
            className="truncate text-[14px] font-semibold text-[#2d5a4c] transition-colors hover:underline"
          >
            {row.name}
          </Link>
          <span className="text-[11px] text-[#737875]">{row.code}</span>
        </div>
      ),
    },
    {
      key: "language_level",
      header: "Язык и уровень",
      widthMode: "fill",
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-[13px] text-[#1c211f]">
            {row.language_name}
          </span>
          <span className="text-[11px] text-[#737875]">
            {row.level_name} ({row.level_code})
          </span>
        </div>
      ),
    },
    {
      key: "age_category",
      header: "Возрастная категория",
      widthMode: "fill",
      render: (row) => (
        <span className="text-[13px] text-[#1c211f]">
          {row.age_category_name} ({row.age_category_from}–{row.age_category_to})
        </span>
      ),
    },
    {
      key: "lessons_count",
      header: "Количество уроков",
      widthMode: "fill",
      render: (row) => (
        <span className="text-[13px] text-[#1c211f]">
          {formatLessonsCount(row.lessons_count)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Статус",
      widthMode: "hug",
      render: (row) => (
        <StatusBadge
          status={row.is_active ? "active" : "archived"}
          label={row.is_active ? "Активный" : "В архиве"}
        />
      ),
    },
    {
      key: "actions",
      header: "",
      widthMode: "fixed",
      width: "64px",
      align: "right",
      render: (row) => (
        <div className="flex justify-end">
          <button
            type="button"
            aria-label={`Действия для плана ${row.name}`}
            onClick={(e) => {
              const anchorEl = e.currentTarget;
              setActionsMenu((prev) =>
                prev?.plan.id === row.id ? null : { plan: row, anchorEl },
              );
            }}
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-hover,#f1efea)]"
          >
            <Menu className="size-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold leading-tight text-[#1c211f]">
          Учебные планы
        </h1>
        <Button
          type="button"
          variant="primary"
          size="md"
          leadingIcon={<Plus className="size-4" />}
          onClick={() => navigate("/study-plans/new")}
        >
          Создать учебный план
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все", count: counts.all },
          { id: "active", label: "Активные", count: counts.active },
          { id: "archived", label: "В архиве", count: counts.archived },
        ]}
        activeTabId={statusTab}
        onTabChange={(nextTab) => {
          setStatusTab(nextTab as StudyPlanStatusTab);
          setPage(1);
        }}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Поиск по названию или коду..."
        onFilterClick={() => setFilterOpen((prev) => !prev)}
        filterOpen={filterOpen}
        onFilterClose={() => setFilterOpen(false)}
        filterMenu={
          <StudyPlanFiltersDropdown
            languages={languageList}
            levels={levelList}
            ageCategories={ageCategoryList}
            languageIds={languageIds}
            levelIds={levelIds}
            ageCategoryIds={ageCategoryIds}
            onApply={(next) => {
              setLanguageIds(next.languageIds);
              setLevelIds(next.levelIds);
              setAgeCategoryIds(next.ageCategoryIds);
              setPage(1);
            }}
            onReset={() => {
              setLanguageIds([]);
              setLevelIds([]);
              setAgeCategoryIds([]);
              setPage(1);
            }}
            onClose={() => setFilterOpen(false)}
          />
        }
        filterChips={
          languageIds.length > 0 ||
          levelIds.length > 0 ||
          ageCategoryIds.length > 0 ? (
            <>
              {languageIds.length > 0 && (
                <FilterChip
                  label="Язык"
                  value={selectedLanguageLabel}
                  onRemove={() => {
                    setLanguageIds([]);
                    setPage(1);
                  }}
                />
              )}
              {levelIds.length > 0 && (
                <FilterChip
                  label="Уровень"
                  value={selectedLevelLabel}
                  onRemove={() => {
                    setLevelIds([]);
                    setPage(1);
                  }}
                />
              )}
              {ageCategoryIds.length > 0 && (
                <FilterChip
                  label="Возраст"
                  value={selectedAgeLabel}
                  onRemove={() => {
                    setAgeCategoryIds([]);
                    setPage(1);
                  }}
                />
              )}
            </>
          ) : undefined
        }
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        onPageChange={setPage}
        emptyText={
          studyPlansQuery.isLoading
            ? "Загрузка учебных планов..."
            : "Учебные планы не найдены."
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
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "view",
                label: "Открыть карточку",
                icon: <Eye className="size-4" />,
                onClick: () => {
                  const targetId = actionsMenu.plan.id;
                  setActionsMenu(null);
                  navigate(`/study-plans/${targetId}`);
                },
              },
              {
                id: "copy",
                label: "Сделать копию",
                icon: <Copy className="size-4" />,
                onClick: () => {
                  setCopyTarget(actionsMenu.plan);
                  setActionsMenu(null);
                },
              },
              ...(actionsMenu.plan.is_active
                ? [
                    {
                      id: "archive",
                      label: "Архивировать",
                      icon: <Archive className="size-4" />,
                      variant: "danger" as const,
                      onClick: () => {
                        setArchiveTarget(actionsMenu.plan);
                        setActionsMenu(null);
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </AnchoredDropdown>

      <StudyPlanArchiveModal
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        plan={archiveTarget}
        loading={archiveMutation.isPending}
        onConfirm={() => {
          if (archiveTarget) {
            archiveMutation.mutate(archiveTarget.id);
          }
        }}
      />

      <StudyPlanCopyModal
        open={Boolean(copyTarget)}
        onOpenChange={(open) => {
          if (!open) setCopyTarget(null);
        }}
        plan={copyTarget}
        loading={copyMutation.isPending}
        onSubmit={(values) => {
          if (copyTarget) {
            copyMutation.mutate({ id: copyTarget.id, payload: values });
          }
        }}
      />
    </section>
  );
}
