import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Menu,
  Plus,
  Trash2,
} from "lucide-react";
import {
  type AgeCategory,
  AnchoredDropdown,
  type BellSchedule,
  Button,
  type ContactType,
  type ContactValidationType,
  createAgeCategory,
  createBellSchedule,
  createCheckpointType,
  createClassroomEquipment,
  createContactType,
  createEmploymentType,
  createJournalSpecialSymbol,
  createLanguage,
  createLevel,
  createStaffPosition,
  deleteAgeCategory,
  deleteBellSchedule,
  deleteCheckpointType,
  deleteClassroomEquipment,
  deleteContactType,
  deleteEmploymentType,
  deleteJournalSpecialSymbol,
  deleteLanguage,
  deleteLevel,
  deleteStaffPosition,
  type JournalSpecialSymbol,
  RowActionsMenu,
  type TeacherEmploymentType,
  updateAgeCategory,
  updateBellSchedule,
  updateCheckpointType,
  updateClassroomEquipment,
  updateContactType,
  updateEmploymentType,
  updateJournalSpecialSymbol,
  updateLanguage,
  updateLevel,
  updateStaffPosition,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  AgeCategoryModal,
  BellScheduleModal,
  CONTACT_VALIDATION_TYPE_LABELS,
  ContactTypeModal,
  DictionaryCodeNameModal,
  DictionaryDeleteConfirmModal,
  EmploymentTypeModal,
  JournalSpecialSymbolModal,
} from "../../components/DictionaryModals";
import { SchoolInfoCard } from "../../components/SchoolInfoCard";

interface CodeNameRow {
  id: number;
  code: string;
  name: string;
}

type CodeNameDictionaryKind =
  | "languages"
  | "levels"
  | "classroomEquipment"
  | "checkpointTypes"
  | "staffPositions";

type AnyDictionaryKind =
  | CodeNameDictionaryKind
  | "ageCategories"
  | "employmentTypes"
  | "bellSchedules"
  | "journalSpecialSymbols"
  | "contactTypes";

interface DictionaryConfig {
  kind: CodeNameDictionaryKind;
  title: string;
  createTitle: string;
  editTitle: string;
  description: string;
  nameLabel?: string;
  codePlaceholder: string;
  namePlaceholder: string;
}

const DICTIONARY_CONFIGS: Record<CodeNameDictionaryKind, DictionaryConfig> = {
  languages: {
    kind: "languages",
    title: "Изучаемые языки",
    createTitle: "Добавить запись — Изучаемые языки",
    editTitle: "Редактировать — Изучаемые языки",
    description:
      "Укажите уникальный код и отображаемое название записи справочника.",
    codePlaceholder: "Например, ENG-US",
    namePlaceholder: "Например, Английский язык (США)",
  },
  levels: {
    kind: "levels",
    title: "Уровни владения языком",
    createTitle: "Уровень владения языком",
    editTitle: "Редактировать уровень владения языком",
    description: "Укажите код уровня и его отображаемое название.",
    codePlaceholder: "Например, 1-LVL",
    namePlaceholder: "Например, Начальный (A1)",
  },
  classroomEquipment: {
    kind: "classroomEquipment",
    title: "Оснащение кабинетов",
    createTitle: "Оснащение кабинетов",
    editTitle: "Редактировать оснащение кабинета",
    description: "Укажите код и название предмета оснащения.",
    nameLabel: "Название предмета",
    codePlaceholder: "Например, PC",
    namePlaceholder: "Например, Персональный компьютер",
  },
  checkpointTypes: {
    kind: "checkpointTypes",
    title: "Типы контрольных точек",
    createTitle: "Тип контрольной точки",
    editTitle: "Редактировать тип контрольной точки",
    description: "Укажите код и название типа контрольной точки.",
    codePlaceholder: "Например, CS",
    namePlaceholder: "Например, Контрольная работа",
  },
  staffPositions: {
    kind: "staffPositions",
    title: "Административные должности",
    createTitle: "Административная должность",
    editTitle: "Редактировать административную должность",
    description: "Укажите код и название должности сотрудника.",
    codePlaceholder: "Например, TEACHER",
    namePlaceholder: "Например, Преподаватель",
  },
};

function extractApiError(err: unknown, fallback: string): string {
  const data = (
    err as {
      response?: {
        data?: Record<string, unknown>;
      };
    }
  )?.response?.data;
  if (!data || typeof data !== "object") return fallback;
  if (typeof data.detail === "string" && data.detail) return data.detail;
  for (const val of Object.values(data)) {
    if (typeof val === "string" && val) return val;
    if (Array.isArray(val) && typeof val[0] === "string" && val[0]) {
      return val[0];
    }
  }
  return fallback;
}

interface DictionaryColumn<TRow> {
  key: string;
  header: string;
  widthClass?: string;
  render: (row: TRow) => React.ReactNode;
}

interface DictionaryTableCardProps<TRow extends { id: number }> {
  title: string;
  items: TRow[];
  isLoading: boolean;
  columns?: DictionaryColumn<TRow>[];
  onAddClick: () => void;
  onEditClick: (item: TRow) => void;
  onDeleteClick: (item: TRow) => void;
}

function DictionaryTableCard<TRow extends { id: number }>({
  title,
  items,
  isLoading,
  columns,
  onAddClick,
  onEditClick,
  onDeleteClick,
}: DictionaryTableCardProps<TRow>) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [menuState, setMenuState] = React.useState<{
    item: TRow;
    anchorEl: HTMLElement;
  } | null>(null);

  const resolvedColumns: DictionaryColumn<TRow>[] =
    columns ??
    ([
      {
        key: "code",
        header: "Код",
        widthClass: "w-[96px] shrink-0 font-medium",
        render: (row) => (row as unknown as CodeNameRow).code,
      },
      {
        key: "name",
        header: "Название",
        widthClass: "min-w-0 flex-1",
        render: (row) => (row as unknown as CodeNameRow).name,
      },
    ] satisfies DictionaryColumn<TRow>[]);

  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-5 py-[18px]">
      <div className="flex items-center justify-between gap-3">
        <h3
          title={title}
          className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[15px] font-semibold text-[var(--text-primary,#1a202c)] [mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)] [-webkit-mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)]"
        >
          {title}
        </h3>
        <div className="flex shrink-0 items-center gap-2.5">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onAddClick}
            leadingIcon={<Plus className="size-4" />}
          >
            Добавить запись
          </Button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[6px] px-1.5 py-1 text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-card-subtle,#faf9f5)] hover:text-[var(--text-primary,#1a202c)]"
          >
            {collapsed ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronUp className="size-3.5" />
            )}
            <span>{collapsed ? "Развернуть" : "Свернуть"}</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="flex flex-col">
          <div className="flex items-center gap-3 rounded-[6px] bg-[var(--surface-card-subtle,#faf9f5)] px-2.5 py-2 text-[11px] font-medium text-[var(--text-muted,#718096)]">
            {resolvedColumns.map((col) => (
              <span
                key={col.key}
                className={col.widthClass ?? "min-w-0 flex-1"}
              >
                {col.header}
              </span>
            ))}
            <span className="w-[56px] shrink-0 text-right">Действие</span>
          </div>

          {isLoading ? (
            <p className="px-2.5 py-4 text-[13px] text-[var(--text-muted,#718096)]">
              Загрузка...
            </p>
          ) : items.length === 0 ? (
            <p className="px-2.5 py-4 text-[13px] text-[var(--text-muted,#718096)]">
              Записи отсутствуют.
            </p>
          ) : (
            items.map((item, idx) => (
              <div
                key={item.id}
                className={`flex items-center gap-3 px-2.5 py-2 ${
                  idx < items.length - 1
                    ? "border-b border-[var(--border-subtle,#ebe8df)]"
                    : ""
                }`}
              >
                {resolvedColumns.map((col) => (
                  <span
                    key={col.key}
                    className={`truncate text-[13px] text-[var(--text-primary,#1a202c)] ${
                      col.widthClass ?? "min-w-0 flex-1"
                    }`}
                  >
                    {col.render(item)}
                  </span>
                ))}
                <div className="flex w-[56px] shrink-0 items-center justify-end">
                  <button
                    type="button"
                    aria-label="Действия с записью"
                    onClick={(e) =>
                      setMenuState({ item, anchorEl: e.currentTarget })
                    }
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-card-subtle,#faf9f5)] hover:text-[var(--text-primary,#1a202c)]"
                  >
                    <Menu className="size-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <AnchoredDropdown
        open={Boolean(menuState)}
        anchorEl={menuState?.anchorEl ?? null}
        onClose={() => setMenuState(null)}
        align="right"
      >
        {menuState && (
          <RowActionsMenu
            title="Действия с записью"
            onClose={() => setMenuState(null)}
            actions={[
              {
                id: "edit",
                label: "Редактировать",
                icon: <Edit3 className="size-4" />,
                onClick: () => {
                  const target = menuState.item;
                  setMenuState(null);
                  onEditClick(target);
                },
              },
              {
                id: "delete",
                label: "Удалить запись",
                icon: <Trash2 className="size-4" />,
                variant: "danger",
                onClick: () => {
                  const target = menuState.item;
                  setMenuState(null);
                  onDeleteClick(target);
                },
              },
            ]}
          />
        )}
      </AnchoredDropdown>
    </div>
  );
}

export function StaffAndDictionariesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const {
    languages,
    levels,
    ageCategories,
    classroomEquipment,
    checkpointTypes,
    staffPositions,
    employmentTypes,
    bellSchedules,
    journalSpecialSymbols,
    contactTypes,
  } = useDictionaries();

  const [formModal, setFormModal] = React.useState<{
    kind: CodeNameDictionaryKind;
    mode: "create" | "edit";
    item?: CodeNameRow;
  } | null>(null);

  const [ageModal, setAgeModal] = React.useState<{
    mode: "create" | "edit";
    item?: AgeCategory;
  } | null>(null);

  const [employmentModal, setEmploymentModal] = React.useState<{
    mode: "create" | "edit";
    item?: TeacherEmploymentType;
  } | null>(null);

  const [bellModal, setBellModal] = React.useState<{
    mode: "create" | "edit";
    item?: BellSchedule;
  } | null>(null);

  const [symbolModal, setSymbolModal] = React.useState<{
    mode: "create" | "edit";
    item?: JournalSpecialSymbol;
  } | null>(null);

  const [contactTypeModal, setContactTypeModal] = React.useState<{
    mode: "create" | "edit";
    item?: ContactType;
  } | null>(null);

  const [deleteModal, setDeleteModal] = React.useState<{
    kind: AnyDictionaryKind;
    id: number;
    label: string;
  } | null>(null);

  const invalidateDictionaries = () => {
    void queryClient.invalidateQueries({ queryKey: ["dictionaries"] });
  };

  const saveMutation = useMutation({
    mutationFn: async ({
      kind,
      mode,
      id,
      values,
    }: {
      kind: CodeNameDictionaryKind;
      mode: "create" | "edit";
      id?: number;
      values: { code: string; name: string };
    }) => {
      switch (kind) {
        case "languages":
          return mode === "create"
            ? createLanguage(values)
            : updateLanguage(id!, values);
        case "levels":
          return mode === "create"
            ? createLevel(values)
            : updateLevel(id!, values);
        case "classroomEquipment":
          return mode === "create"
            ? createClassroomEquipment(values)
            : updateClassroomEquipment(id!, values);
        case "checkpointTypes":
          return mode === "create"
            ? createCheckpointType(values)
            : updateCheckpointType(id!, values);
        case "staffPositions":
          return mode === "create"
            ? createStaffPosition(values)
            : updateStaffPosition(id!, values);
      }
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create" ? "Запись добавлена." : "Запись обновлена.",
      );
      setFormModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось сохранить запись."));
    },
  });

  const saveAgeMutation = useMutation({
    mutationFn: async ({
      mode,
      id,
      values,
    }: {
      mode: "create" | "edit";
      id?: number;
      values: { code: string; name: string; age_from: number; age_to: number };
    }) => {
      return mode === "create"
        ? createAgeCategory(values)
        : updateAgeCategory(id!, values);
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create" ? "Категория добавлена." : "Категория обновлена.",
      );
      setAgeModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось сохранить категорию."));
    },
  });

  const saveEmploymentMutation = useMutation({
    mutationFn: async ({
      mode,
      id,
      values,
    }: {
      mode: "create" | "edit";
      id?: number;
      values: { code: string; name: string; hours_per_week: number };
    }) => {
      return mode === "create"
        ? createEmploymentType(values)
        : updateEmploymentType(id!, values);
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create" ? "График добавлен." : "График обновлен.",
      );
      setEmploymentModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось сохранить график."));
    },
  });

  const saveBellMutation = useMutation({
    mutationFn: async ({
      mode,
      id,
      values,
    }: {
      mode: "create" | "edit";
      id?: number;
      values: { lesson_number: number; start_time: string; end_time: string };
    }) => {
      return mode === "create"
        ? createBellSchedule(values)
        : updateBellSchedule(id!, values);
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create" ? "Звонок добавлен." : "Звонок обновлен.",
      );
      setBellModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось сохранить звонок."));
    },
  });

  const saveSymbolMutation = useMutation({
    mutationFn: async ({
      mode,
      id,
      values,
    }: {
      mode: "create" | "edit";
      id?: number;
      values: { symbol: string; name: string; comment: string };
    }) => {
      return mode === "create"
        ? createJournalSpecialSymbol(values)
        : updateJournalSpecialSymbol(id!, values);
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create" ? "Символ добавлен." : "Символ обновлён.",
      );
      setSymbolModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось сохранить символ."));
    },
  });

  const saveContactTypeMutation = useMutation({
    mutationFn: async ({
      mode,
      id,
      values,
    }: {
      mode: "create" | "edit";
      id?: number;
      values: {
        code: string;
        name: string;
        validation_type: ContactValidationType;
      };
    }) => {
      return mode === "create"
        ? createContactType(values)
        : updateContactType(id!, values);
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create"
          ? "Тип контакта добавлен."
          : "Тип контакта обновлён.",
      );
      setContactTypeModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось сохранить тип контакта."));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async ({
      kind,
      id,
    }: {
      kind: AnyDictionaryKind;
      id: number;
    }) => {
      switch (kind) {
        case "languages":
          await deleteLanguage(id);
          break;
        case "levels":
          await deleteLevel(id);
          break;
        case "ageCategories":
          await deleteAgeCategory(id);
          break;
        case "classroomEquipment":
          await deleteClassroomEquipment(id);
          break;
        case "checkpointTypes":
          await deleteCheckpointType(id);
          break;
        case "staffPositions":
          await deleteStaffPosition(id);
          break;
        case "employmentTypes":
          await deleteEmploymentType(id);
          break;
        case "bellSchedules":
          await deleteBellSchedule(id);
          break;
        case "journalSpecialSymbols":
          await deleteJournalSpecialSymbol(id);
          break;
        case "contactTypes":
          await deleteContactType(id);
          break;
      }
    },
    onSuccess: () => {
      toast.success("Запись удалена.");
      setDeleteModal(null);
      invalidateDictionaries();
    },
    onError: (err: unknown) => {
      toast.error(
        extractApiError(
          err,
          "Не удалось удалить запись (возможно, она используется в других разделах).",
        ),
      );
    },
  });

  const activeConfig = formModal ? DICTIONARY_CONFIGS[formModal.kind] : null;

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
          Справочники и настройки
        </h1>
        <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
          Управление учебными справочниками и параметрами языковой школы.
        </p>
      </div>

      <SchoolInfoCard />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <DictionaryTableCard
          title={DICTIONARY_CONFIGS.languages.title}
          items={languages.data ?? []}
          isLoading={languages.isLoading}
          onAddClick={() =>
            setFormModal({ kind: "languages", mode: "create" })
          }
          onEditClick={(item) =>
            setFormModal({ kind: "languages", mode: "edit", item })
          }
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "languages",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title={DICTIONARY_CONFIGS.levels.title}
          items={levels.data ?? []}
          isLoading={levels.isLoading}
          onAddClick={() => setFormModal({ kind: "levels", mode: "create" })}
          onEditClick={(item) =>
            setFormModal({ kind: "levels", mode: "edit", item })
          }
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "levels",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title="Возрастные категории"
          items={ageCategories.data ?? []}
          isLoading={ageCategories.isLoading}
          onAddClick={() => setAgeModal({ mode: "create" })}
          onEditClick={(item) => setAgeModal({ mode: "edit", item })}
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "ageCategories",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title={DICTIONARY_CONFIGS.classroomEquipment.title}
          items={classroomEquipment.data ?? []}
          isLoading={classroomEquipment.isLoading}
          onAddClick={() =>
            setFormModal({ kind: "classroomEquipment", mode: "create" })
          }
          onEditClick={(item) =>
            setFormModal({ kind: "classroomEquipment", mode: "edit", item })
          }
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "classroomEquipment",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title={DICTIONARY_CONFIGS.checkpointTypes.title}
          items={checkpointTypes.data ?? []}
          isLoading={checkpointTypes.isLoading}
          onAddClick={() =>
            setFormModal({ kind: "checkpointTypes", mode: "create" })
          }
          onEditClick={(item) =>
            setFormModal({ kind: "checkpointTypes", mode: "edit", item })
          }
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "checkpointTypes",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title={DICTIONARY_CONFIGS.staffPositions.title}
          items={staffPositions.data ?? []}
          isLoading={staffPositions.isLoading}
          onAddClick={() =>
            setFormModal({ kind: "staffPositions", mode: "create" })
          }
          onEditClick={(item) =>
            setFormModal({ kind: "staffPositions", mode: "edit", item })
          }
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "staffPositions",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title="Занятость преподавателей"
          items={employmentTypes.data ?? []}
          isLoading={employmentTypes.isLoading}
          columns={[
            {
              key: "code",
              header: "Код",
              widthClass: "w-[90px] shrink-0 font-medium",
              render: (row) => row.code,
            },
            {
              key: "name",
              header: "Название",
              widthClass: "min-w-0 flex-1",
              render: (row) => row.name,
            },
            {
              key: "hours_per_week",
              header: "Часов/нед.",
              widthClass: "w-[72px] shrink-0",
              render: (row) => row.hours_per_week,
            },
          ]}
          onAddClick={() => setEmploymentModal({ mode: "create" })}
          onEditClick={(item) => setEmploymentModal({ mode: "edit", item })}
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "employmentTypes",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title="Расписание звонков"
          items={bellSchedules.data ?? []}
          isLoading={bellSchedules.isLoading}
          columns={[
            {
              key: "lesson_number",
              header: "Урок",
              widthClass: "w-[56px] shrink-0 font-medium",
              render: (row) => row.lesson_number,
            },
            {
              key: "start_time",
              header: "Начало",
              widthClass: "min-w-0 flex-1",
              render: (row) => row.start_time,
            },
            {
              key: "end_time",
              header: "Конец",
              widthClass: "min-w-0 flex-1",
              render: (row) => row.end_time,
            },
          ]}
          onAddClick={() => setBellModal({ mode: "create" })}
          onEditClick={(item) => setBellModal({ mode: "edit", item })}
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "bellSchedules",
              id: item.id,
              label: `Урок ${item.lesson_number} (${item.start_time}–${item.end_time})`,
            })
          }
        />

        <DictionaryTableCard
          title="Специальные символы журнала"
          items={journalSpecialSymbols.data ?? []}
          isLoading={journalSpecialSymbols.isLoading}
          columns={[
            {
              key: "symbol",
              header: "Символ",
              widthClass: "w-[76px] shrink-0 font-semibold",
              render: (row) => row.symbol,
            },
            {
              key: "name",
              header: "Название",
              widthClass: "w-[160px] shrink-0",
              render: (row) => row.name,
            },
            {
              key: "comment",
              header: "Комментарий",
              widthClass: "min-w-0 flex-1 text-[var(--text-secondary,#4a5568)]",
              render: (row) => row.comment || "—",
            },
          ]}
          onAddClick={() => setSymbolModal({ mode: "create" })}
          onEditClick={(item) => setSymbolModal({ mode: "edit", item })}
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "journalSpecialSymbols",
              id: item.id,
              label: `${item.symbol} · ${item.name}`,
            })
          }
        />

        <DictionaryTableCard
          title="Типы контактов"
          items={contactTypes.data ?? []}
          isLoading={contactTypes.isLoading}
          columns={[
            {
              key: "code",
              header: "Код",
              widthClass: "w-[96px] shrink-0 font-semibold",
              render: (row) => row.code,
            },
            {
              key: "name",
              header: "Название",
              widthClass: "w-[150px] shrink-0",
              render: (row) => row.name,
            },
            {
              key: "validation_type",
              header: "Тип валидации",
              widthClass: "min-w-0 flex-1 text-[var(--text-secondary,#4a5568)]",
              render: (row) =>
                CONTACT_VALIDATION_TYPE_LABELS[row.validation_type] ??
                row.validation_type,
            },
          ]}
          onAddClick={() => setContactTypeModal({ mode: "create" })}
          onEditClick={(item) => setContactTypeModal({ mode: "edit", item })}
          onDeleteClick={(item) =>
            setDeleteModal({
              kind: "contactTypes",
              id: item.id,
              label: `${item.code} · ${item.name}`,
            })
          }
        />
      </div>

      {activeConfig && formModal && (
        <DictionaryCodeNameModal
          open
          onOpenChange={(open) => {
            if (!open) setFormModal(null);
          }}
          title={
            formModal.mode === "create"
              ? activeConfig.createTitle
              : activeConfig.editTitle
          }
          description={activeConfig.description}
          nameLabel={activeConfig.nameLabel}
          codePlaceholder={activeConfig.codePlaceholder}
          namePlaceholder={activeConfig.namePlaceholder}
          initialCode={formModal.item?.code ?? ""}
          initialName={formModal.item?.name ?? ""}
          submitLabel={formModal.mode === "create" ? "Добавить" : "Сохранить"}
          loading={saveMutation.isPending}
          onSubmit={(values) =>
            saveMutation.mutate({
              kind: formModal.kind,
              mode: formModal.mode,
              id: formModal.item?.id,
              values,
            })
          }
        />
      )}

      {ageModal && (
        <AgeCategoryModal
          open
          onOpenChange={(open) => {
            if (!open) setAgeModal(null);
          }}
          title={
            ageModal.mode === "create"
              ? "Возрастная категория"
              : "Редактировать возрастную категорию"
          }
          initialValues={
            ageModal.item
              ? {
                  code: ageModal.item.code,
                  name: ageModal.item.name,
                  age_from: ageModal.item.age_from,
                  age_to: ageModal.item.age_to,
                }
              : undefined
          }
          submitLabel={ageModal.mode === "create" ? "Добавить" : "Сохранить"}
          loading={saveAgeMutation.isPending}
          onSubmit={(values) =>
            saveAgeMutation.mutate({
              mode: ageModal.mode,
              id: ageModal.item?.id,
              values,
            })
          }
        />
      )}

      {employmentModal && (
        <EmploymentTypeModal
          open
          onOpenChange={(open) => {
            if (!open) setEmploymentModal(null);
          }}
          title={
            employmentModal.mode === "create"
              ? "Добавить график занятости"
              : "Редактировать график занятости"
          }
          initialValues={
            employmentModal.item
              ? {
                  code: employmentModal.item.code,
                  name: employmentModal.item.name,
                  hours_per_week: employmentModal.item.hours_per_week,
                }
              : undefined
          }
          submitLabel={
            employmentModal.mode === "create" ? "Добавить" : "Сохранить"
          }
          loading={saveEmploymentMutation.isPending}
          onSubmit={(values) =>
            saveEmploymentMutation.mutate({
              mode: employmentModal.mode,
              id: employmentModal.item?.id,
              values,
            })
          }
        />
      )}

      {bellModal && (
        <BellScheduleModal
          open
          onOpenChange={(open) => {
            if (!open) setBellModal(null);
          }}
          title={
            bellModal.mode === "create"
              ? "Добавить звонок в расписание"
              : "Редактировать звонок в расписании"
          }
          initialValues={
            bellModal.item
              ? {
                  lesson_number: bellModal.item.lesson_number,
                  start_time: bellModal.item.start_time,
                  end_time: bellModal.item.end_time,
                }
              : undefined
          }
          submitLabel={bellModal.mode === "create" ? "Добавить" : "Сохранить"}
          loading={saveBellMutation.isPending}
          onSubmit={(values) =>
            saveBellMutation.mutate({
              mode: bellModal.mode,
              id: bellModal.item?.id,
              values,
            })
          }
        />
      )}

      {symbolModal && (
        <JournalSpecialSymbolModal
          open
          onOpenChange={(open) => {
            if (!open) setSymbolModal(null);
          }}
          title={
            symbolModal.mode === "create"
              ? "Добавить специальный символ журнала"
              : "Редактировать специальный символ журнала"
          }
          initialValues={
            symbolModal.item
              ? {
                  symbol: symbolModal.item.symbol,
                  name: symbolModal.item.name,
                  comment: symbolModal.item.comment,
                }
              : undefined
          }
          submitLabel={symbolModal.mode === "create" ? "Добавить" : "Сохранить"}
          loading={saveSymbolMutation.isPending}
          onSubmit={(values) =>
            saveSymbolMutation.mutate({
              mode: symbolModal.mode,
              id: symbolModal.item?.id,
              values,
            })
          }
        />
      )}

      {contactTypeModal && (
        <ContactTypeModal
          open
          onOpenChange={(open) => {
            if (!open) setContactTypeModal(null);
          }}
          title={
            contactTypeModal.mode === "create"
              ? "Добавить тип контакта"
              : "Редактировать тип контакта"
          }
          initialValues={
            contactTypeModal.item
              ? {
                  code: contactTypeModal.item.code,
                  name: contactTypeModal.item.name,
                  validation_type: contactTypeModal.item.validation_type,
                }
              : undefined
          }
          submitLabel={
            contactTypeModal.mode === "create" ? "Добавить" : "Сохранить"
          }
          loading={saveContactTypeMutation.isPending}
          onSubmit={(values) =>
            saveContactTypeMutation.mutate({
              mode: contactTypeModal.mode,
              id: contactTypeModal.item?.id,
              values,
            })
          }
        />
      )}

      {deleteModal && (
        <DictionaryDeleteConfirmModal
          open
          onOpenChange={(open) => {
            if (!open) setDeleteModal(null);
          }}
          itemLabel={deleteModal.label}
          loading={deleteMutation.isPending}
          onConfirm={() =>
            deleteMutation.mutate({
              kind: deleteModal.kind,
              id: deleteModal.id,
            })
          }
        />
      )}
    </section>
  );
}
