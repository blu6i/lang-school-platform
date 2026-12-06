import * as React from "react";
import { X } from "lucide-react";
import {
  type AgeCategory,
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
  IconButton,
  Input,
  type Language,
  type Level,
  MultiSelectFilterField,
  type StudyPlanListItem,
} from "@lang-school/shared";

/**
 * Формирует предупреждение о количестве активных групп, прикреплённых к учебному плану.
 *
 * @param count Количество активных групп.
 */
function formatGroupsWarning(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return `К плану прикреплены ${count} активных групп`;
  }
  if (mod10 === 1) {
    return `К плану прикреплена ${count} активная группа`;
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return `К плану прикреплены ${count} активные группы`;
  }
  return `К плану прикреплены ${count} активных групп`;
}

export interface StudyPlanArchiveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: StudyPlanListItem | null;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения архивации учебного плана.
 */
export function StudyPlanArchiveModal({
  open,
  onOpenChange,
  plan,
  loading = false,
  onConfirm,
}: StudyPlanArchiveModalProps) {
  const activeGroupsCount = plan?.active_groups_count ?? 0;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Архивация учебного плана"
      warningTitle={
        activeGroupsCount > 0
          ? formatGroupsWarning(activeGroupsCount)
          : undefined
      }
      warningDescription={
        plan
          ? `План «${plan.name}» станет недоступен для новых групп.`
          : undefined
      }
      confirmLabel="Архивировать"
      cancelLabel="Отмена"
      confirmVariant="danger"
      loading={loading}
      onConfirm={onConfirm}
    />
  );
}

export interface StudyPlanCopyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: StudyPlanListItem | null;
  loading?: boolean;
  onSubmit: (values: { name: string; code: string }) => void;
}

/**
 * Модальное окно создания копии учебного плана с заданием нового названия и кода.
 */
export function StudyPlanCopyModal({
  open,
  onOpenChange,
  plan,
  loading = false,
  onSubmit,
}: StudyPlanCopyModalProps) {
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [nameError, setNameError] = React.useState<string | undefined>();
  const [codeError, setCodeError] = React.useState<string | undefined>();

  React.useEffect(() => {
    if (open && plan) {
      setName(`${plan.name} (Копия)`);
      const suggestedCode = `${plan.code}-COPY`.slice(0, 64);
      setCode(suggestedCode);
      setNameError(undefined);
      setCodeError(undefined);
    }
  }, [open, plan]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedCode = code.trim();
    let hasError = false;

    if (!trimmedName) {
      setNameError("Укажите название нового учебного плана.");
      hasError = true;
    } else if (trimmedName.length > 255) {
      setNameError("Максимальная длина названия — 255 символов.");
      hasError = true;
    } else {
      setNameError(undefined);
    }

    if (!trimmedCode) {
      setCodeError("Укажите кодовое название.");
      hasError = true;
    } else if (trimmedCode.length > 64) {
      setCodeError("Максимальная длина кодового названия — 64 символа.");
      hasError = true;
    } else {
      setCodeError(undefined);
    }

    if (hasError) return;
    onSubmit({ name: trimmedName, code: trimmedCode });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(460px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[14px] border border-[#e5e5e3] bg-white p-6 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[#1c2129]">
            Копирование учебного плана
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4 text-[#737a85]" />
          </IconButton>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Название нового плана"
            required
            maxLength={255}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Английский — Уровень 1 (Копия)"
            error={nameError}
          />
          <Input
            label="Кодовое название"
            required
            maxLength={64}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="UP-ENG-LVL1-18-COPY"
            error={codeError}
          />

          <DialogFooter className="mt-0 flex items-center justify-end gap-2 sm:space-x-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={loading}
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={loading}
            >
              Создать копию
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface StudyPlanFiltersDropdownProps {
  languages: Language[];
  levels: Level[];
  ageCategories: AgeCategory[];
  languageIds: string[];
  levelIds: string[];
  ageCategoryIds: string[];
  onApply: (next: {
    languageIds: string[];
    levelIds: string[];
    ageCategoryIds: string[];
  }) => void;
  onReset: () => void;
  onClose: () => void;
}

/**
 * Выпадающая панель фильтрации учебных планов по языкам, уровням и возрастным категориям.
 */
export function StudyPlanFiltersDropdown({
  languages,
  levels,
  ageCategories,
  languageIds,
  levelIds,
  ageCategoryIds,
  onApply,
  onReset,
  onClose,
}: StudyPlanFiltersDropdownProps) {
  const [draftLanguages, setDraftLanguages] =
    React.useState<string[]>(languageIds);
  const [draftLevels, setDraftLevels] = React.useState<string[]>(levelIds);
  const [draftAgeCategories, setDraftAgeCategories] =
    React.useState<string[]>(ageCategoryIds);

  React.useEffect(() => {
    setDraftLanguages(languageIds);
    setDraftLevels(levelIds);
    setDraftAgeCategories(ageCategoryIds);
  }, [languageIds, levelIds, ageCategoryIds]);

  return (
    <div className="flex w-[min(380px,calc(100vw-2rem))] flex-col gap-4 rounded-[14px] border border-[#e5e5e3] bg-white p-6 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[18px] font-semibold leading-6 text-[#1c2129]">
          Фильтры учебных планов
        </h3>
        <IconButton
          variant="ghost"
          size="sm"
          aria-label="Закрыть фильтры"
          onClick={onClose}
        >
          <X className="size-4 text-[#737a85]" />
        </IconButton>
      </div>

      <MultiSelectFilterField
        label="Язык"
        placeholder="Все языки"
        selectAllLabel="Выбрать все языки"
        selectedValues={draftLanguages}
        onChange={setDraftLanguages}
        options={languages.map((lang) => ({
          value: String(lang.id),
          label: lang.name,
        }))}
      />

      <MultiSelectFilterField
        label="Уровень"
        placeholder="Все уровни"
        selectAllLabel="Выбрать все уровни"
        selectedValues={draftLevels}
        onChange={setDraftLevels}
        options={levels.map((lvl) => ({
          value: String(lvl.id),
          label: `${lvl.name} (${lvl.code})`,
        }))}
      />

      <MultiSelectFilterField
        label="Возрастная категория"
        placeholder="Все категории"
        selectAllLabel="Выбрать все категории"
        selectedValues={draftAgeCategories}
        onChange={setDraftAgeCategories}
        options={ageCategories.map((cat) => ({
          value: String(cat.id),
          label: `${cat.name} (${cat.age_from}–${cat.age_to})`,
        }))}
      />

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() => {
            setDraftLanguages([]);
            setDraftLevels([]);
            setDraftAgeCategories([]);
            onReset();
            onClose();
          }}
        >
          Сбросить
        </Button>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => {
            onApply({
              languageIds: draftLanguages,
              levelIds: draftLevels,
              ageCategoryIds: draftAgeCategories,
            });
            onClose();
          }}
        >
          Применить
        </Button>
      </div>
    </div>
  );
}
