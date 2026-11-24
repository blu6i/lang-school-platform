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
  AnchoredDropdown,
  Button,
  createLanguage,
  createLevel,
  deleteLanguage,
  deleteLevel,
  RowActionsMenu,
  updateLanguage,
  updateLevel,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  DictionaryCodeNameModal,
  DictionaryDeleteConfirmModal,
} from "../../components/DictionaryModals";

interface CodeNameRow {
  id: number;
  code: string;
  name: string;
}

type DictionaryKind = "languages" | "levels";

interface DictionaryConfig {
  kind: DictionaryKind;
  title: string;
  createTitle: string;
  editTitle: string;
  description: string;
  codePlaceholder: string;
  namePlaceholder: string;
}

const DICTIONARY_CONFIGS: Record<DictionaryKind, DictionaryConfig> = {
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
};

function extractApiError(err: unknown, fallback: string): string {
  const data = (
    err as {
      response?: {
        data?: { detail?: string; code?: string[]; name?: string[] };
      };
    }
  )?.response?.data;
  if (data?.detail) return data.detail;
  if (data?.code?.[0]) return data.code[0];
  if (data?.name?.[0]) return data.name[0];
  return fallback;
}

interface DictionaryTableCardProps {
  title: string;
  items: CodeNameRow[];
  isLoading: boolean;
  onAddClick: () => void;
  onEditClick: (item: CodeNameRow) => void;
  onDeleteClick: (item: CodeNameRow) => void;
}

function DictionaryTableCard({
  title,
  items,
  isLoading,
  onAddClick,
  onEditClick,
  onDeleteClick,
}: DictionaryTableCardProps) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [menuState, setMenuState] = React.useState<{
    item: CodeNameRow;
    anchorEl: HTMLElement;
  } | null>(null);

  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-5 py-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
          {title}
        </h3>
        <div className="flex items-center gap-2.5">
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
            <span className="w-[96px] shrink-0">Код</span>
            <span className="min-w-0 flex-1">Название</span>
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
                <span className="w-[96px] shrink-0 truncate text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                  {item.code}
                </span>
                <span className="min-w-0 flex-1 text-[13px] text-[var(--text-primary,#1a202c)]">
                  {item.name}
                </span>
                <div className="flex w-[56px] shrink-0 items-center justify-end">
                  <button
                    type="button"
                    aria-label={`Действия для ${item.name}`}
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
  const { languages, levels } = useDictionaries();

  const [formModal, setFormModal] = React.useState<{
    kind: DictionaryKind;
    mode: "create" | "edit";
    item?: CodeNameRow;
  } | null>(null);

  const [deleteModal, setDeleteModal] = React.useState<{
    kind: DictionaryKind;
    item: CodeNameRow;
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
      kind: DictionaryKind;
      mode: "create" | "edit";
      id?: number;
      values: { code: string; name: string };
    }) => {
      if (kind === "languages") {
        return mode === "create"
          ? createLanguage(values)
          : updateLanguage(id!, values);
      }
      return mode === "create"
        ? createLevel(values)
        : updateLevel(id!, values);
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

  const deleteMutation = useMutation({
    mutationFn: async ({
      kind,
      id,
    }: {
      kind: DictionaryKind;
      id: number;
    }) => {
      if (kind === "languages") {
        await deleteLanguage(id);
      } else {
        await deleteLevel(id);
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
          "Не удалось удалить запись (возможно, она используется в группах или заявках).",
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
            setDeleteModal({ kind: "languages", item })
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
          onDeleteClick={(item) => setDeleteModal({ kind: "levels", item })}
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

      {deleteModal && (
        <DictionaryDeleteConfirmModal
          open
          onOpenChange={(open) => {
            if (!open) setDeleteModal(null);
          }}
          itemLabel={`${deleteModal.item.code} · ${deleteModal.item.name}`}
          loading={deleteMutation.isPending}
          onConfirm={() =>
            deleteMutation.mutate({
              kind: deleteModal.kind,
              id: deleteModal.item.id,
            })
          }
        />
      )}
    </section>
  );
}
