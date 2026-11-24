import * as React from "react";
import { X } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
  IconButton,
  Input,
} from "@lang-school/shared";

export interface DictionaryCodeNameModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  nameLabel?: string;
  codePlaceholder?: string;
  namePlaceholder?: string;
  initialCode?: string;
  initialName?: string;
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: { code: string; name: string }) => void;
}

export function DictionaryCodeNameModal({
  open,
  onOpenChange,
  title,
  description,
  nameLabel = "Название",
  codePlaceholder = "Например, ENG-US",
  namePlaceholder = "Введите название",
  initialCode = "",
  initialName = "",
  submitLabel = "Сохранить",
  loading = false,
  onSubmit,
}: DictionaryCodeNameModalProps) {
  const [code, setCode] = React.useState(initialCode);
  const [name, setName] = React.useState(initialName);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setCode(initialCode);
      setName(initialName);
      setErrorMsg(null);
    }
  }, [open, initialCode, initialName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    if (!trimmedCode || !trimmedName) {
      setErrorMsg("Заполните код и название записи.");
      return;
    }
    onSubmit({ code: trimmedCode, name: trimmedName });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(460px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            {title}
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть"
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4" />
          </IconButton>
        </div>

        <p className="text-[13px] leading-[19px] text-[var(--text-secondary,#4a5568)]">
          {description}
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Код"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={codePlaceholder}
          />
          <Input
            label={nameLabel}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={namePlaceholder}
          />

          {errorMsg && (
            <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
              {errorMsg}
            </p>
          )}

          <DialogFooter className="mt-0 flex items-center justify-end gap-2.5 pt-1 sm:space-x-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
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
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface DictionaryDeleteConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemLabel: string;
  loading?: boolean;
  onConfirm: () => void;
}

export function DictionaryDeleteConfirmModal({
  open,
  onOpenChange,
  itemLabel,
  loading = false,
  onConfirm,
}: DictionaryDeleteConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(440px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Удалить запись из справочника?
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть"
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4" />
          </IconButton>
        </div>

        <p className="text-[13px] leading-[19px] text-[var(--text-secondary,#4a5568)]">
          Запись «{itemLabel}» будет удалена без возможности восстановления.
        </p>

        <DialogFooter className="mt-0 flex items-center justify-end gap-2.5 pt-1 sm:space-x-0">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            type="button"
            variant="danger"
            size="md"
            loading={loading}
            onClick={onConfirm}
          >
            Удалить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface AgeCategoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialValues?: {
    code: string;
    name: string;
    age_from: number;
    age_to: number;
  };
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: {
    code: string;
    name: string;
    age_from: number;
    age_to: number;
  }) => void;
}

export function AgeCategoryModal({
  open,
  onOpenChange,
  title = "Возрастная категория",
  initialValues,
  submitLabel = "Сохранить",
  loading = false,
  onSubmit,
}: AgeCategoryModalProps) {
  const [code, setCode] = React.useState(initialValues?.code ?? "");
  const [name, setName] = React.useState(initialValues?.name ?? "");
  const [ageFrom, setAgeFrom] = React.useState(
    initialValues ? String(initialValues.age_from) : "",
  );
  const [ageTo, setAgeTo] = React.useState(
    initialValues ? String(initialValues.age_to) : "",
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setCode(initialValues?.code ?? "");
      setName(initialValues?.name ?? "");
      setAgeFrom(initialValues ? String(initialValues.age_from) : "");
      setAgeTo(initialValues ? String(initialValues.age_to) : "");
      setErrorMsg(null);
    }
  }, [open, initialValues]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    const fromNum = Number(ageFrom);
    const toNum = Number(ageTo);
    if (!trimmedCode || !trimmedName) {
      setErrorMsg("Заполните код и название категории.");
      return;
    }
    if (
      !ageFrom.trim() ||
      !ageTo.trim() ||
      !Number.isInteger(fromNum) ||
      !Number.isInteger(toNum) ||
      fromNum < 0 ||
      toNum < 0
    ) {
      setErrorMsg("Укажите корректный возрастной диапазон (целые числа).");
      return;
    }
    if (fromNum > toNum) {
      setErrorMsg("Возраст «от» не может быть больше возраста «до».");
      return;
    }
    onSubmit({
      code: trimmedCode,
      name: trimmedName,
      age_from: fromNum,
      age_to: toNum,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(460px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            {title}
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть"
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4" />
          </IconButton>
        </div>

        <p className="text-[13px] leading-[19px] text-[var(--text-secondary,#4a5568)]">
          Задайте код, название и возрастной диапазон (от и до).
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Код"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Например, 6-9-KID"
          />
          <Input
            label="Название"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Дети (6–9 лет)"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Возраст от (лет)"
              required
              type="number"
              min={0}
              max={120}
              value={ageFrom}
              onChange={(e) => setAgeFrom(e.target.value)}
              placeholder="6"
            />
            <Input
              label="Возраст до (лет)"
              required
              type="number"
              min={0}
              max={120}
              value={ageTo}
              onChange={(e) => setAgeTo(e.target.value)}
              placeholder="9"
            />
          </div>

          {errorMsg && (
            <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
              {errorMsg}
            </p>
          )}

          <DialogFooter className="mt-0 flex items-center justify-end gap-2.5 pt-1 sm:space-x-0">
            <Button
              type="button"
              variant="secondary"
              size="md"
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
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
