import * as React from "react";
import { X } from "lucide-react";
import {
  Button,
  type ContactValidationType,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
  IconButton,
  Input,
  type SelectOption,
  Textarea,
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

export interface EmploymentTypeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialValues?: {
    code: string;
    name: string;
    hours_per_week: number;
  };
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: {
    code: string;
    name: string;
    hours_per_week: number;
  }) => void;
}

export function EmploymentTypeModal({
  open,
  onOpenChange,
  title = "Добавить график занятости",
  initialValues,
  submitLabel = "Сохранить",
  loading = false,
  onSubmit,
}: EmploymentTypeModalProps) {
  const [code, setCode] = React.useState(initialValues?.code ?? "");
  const [name, setName] = React.useState(initialValues?.name ?? "");
  const [hours, setHours] = React.useState(
    initialValues ? String(initialValues.hours_per_week) : "",
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setCode(initialValues?.code ?? "");
      setName(initialValues?.name ?? "");
      setHours(initialValues ? String(initialValues.hours_per_week) : "");
      setErrorMsg(null);
    }
  }, [open, initialValues]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    const hoursNum = Number(hours);
    if (!trimmedCode || !trimmedName) {
      setErrorMsg("Заполните код и название графика.");
      return;
    }
    if (!hours.trim() || !Number.isInteger(hoursNum) || hoursNum <= 0) {
      setErrorMsg("Укажите корректное количество часов в неделю (> 0).");
      return;
    }
    onSubmit({
      code: trimmedCode,
      name: trimmedName,
      hours_per_week: hoursNum,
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
          Используется при оформлении и расчёте нагрузки преподавателей.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Код"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Например, STANDART"
          />
          <Input
            label="Название"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Стандарт (5/2)"
          />
          <Input
            label="Количество часов в неделю"
            required
            type="number"
            min={1}
            max={168}
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            placeholder="40"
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

export interface BellScheduleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialValues?: {
    lesson_number: number;
    start_time: string;
    end_time: string;
  };
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: {
    lesson_number: number;
    start_time: string;
    end_time: string;
  }) => void;
}

export function BellScheduleModal({
  open,
  onOpenChange,
  title = "Добавить звонок в расписание",
  initialValues,
  submitLabel = "Сохранить",
  loading = false,
  onSubmit,
}: BellScheduleModalProps) {
  const [lessonNumber, setLessonNumber] = React.useState(
    initialValues ? String(initialValues.lesson_number) : "",
  );
  const [startTime, setStartTime] = React.useState(
    initialValues?.start_time ?? "",
  );
  const [endTime, setEndTime] = React.useState(initialValues?.end_time ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setLessonNumber(
        initialValues ? String(initialValues.lesson_number) : "",
      );
      setStartTime(initialValues?.start_time ?? "");
      setEndTime(initialValues?.end_time ?? "");
      setErrorMsg(null);
    }
  }, [open, initialValues]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(lessonNumber);
    if (!lessonNumber.trim() || !Number.isInteger(num) || num < 1) {
      setErrorMsg("Укажите корректный номер урока (>= 1).");
      return;
    }
    const rawStart = startTime.trim();
    const rawEnd = endTime.trim();
    const formatRe = /^\d{2}:\d{2}$/;
    if (!formatRe.test(rawStart) || !formatRe.test(rawEnd)) {
      setErrorMsg("Укажите время начала и окончания в формате ЧЧ:ММ.");
      return;
    }
    const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!timeRe.test(rawStart) || !timeRe.test(rawEnd)) {
      setErrorMsg(
        "Укажите корректное время (часы от 00 до 23, минуты от 00 до 59).",
      );
      return;
    }
    if (rawStart >= rawEnd) {
      setErrorMsg("Время окончания должно быть позже времени начала.");
      return;
    }
    onSubmit({
      lesson_number: num,
      start_time: rawStart,
      end_time: rawEnd,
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
          Задайте номер урока и временной интервал занятия.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Номер урока"
            required
            type="number"
            min={1}
            max={50}
            value={lessonNumber}
            onChange={(e) => setLessonNumber(e.target.value)}
            placeholder="1"
          />
          <Input
            label="Начало занятия"
            required
            fieldType="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
          <Input
            label="Конец занятия"
            required
            fieldType="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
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

export interface JournalSpecialSymbolModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialValues?: {
    symbol: string;
    name: string;
    comment: string;
  };
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: { symbol: string; name: string; comment: string }) => void;
}

export function JournalSpecialSymbolModal({
  open,
  onOpenChange,
  title = "Специальный символ журнала",
  initialValues,
  submitLabel = "Сохранить",
  loading = false,
  onSubmit,
}: JournalSpecialSymbolModalProps) {
  const [symbol, setSymbol] = React.useState(initialValues?.symbol ?? "");
  const [name, setName] = React.useState(initialValues?.name ?? "");
  const [comment, setComment] = React.useState(initialValues?.comment ?? "");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setSymbol(initialValues?.symbol ?? "");
      setName(initialValues?.name ?? "");
      setComment(initialValues?.comment ?? "");
      setErrorMsg(null);
    }
  }, [open, initialValues]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedSymbol = symbol.trim();
    const trimmedName = name.trim();
    if (!trimmedSymbol || !trimmedName) {
      setErrorMsg("Заполните символ и название.");
      return;
    }
    onSubmit({
      symbol: trimmedSymbol,
      name: trimmedName,
      comment: comment.trim(),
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
          Укажите обозначение для журнала посещаемости и успеваемости.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Символ"
            required
            maxLength={16}
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="Например, Н"
          />
          <Input
            label="Название"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Неуважительный пропуск"
          />
          <Textarea
            label="Комментарий"
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Дополнительное пояснение для преподавателей..."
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

export const CONTACT_VALIDATION_TYPE_LABELS: Record<
  ContactValidationType,
  string
> = {
  phone: "Номер телефона",
  bigint: "Целое число",
  string_255: "Строка до 255 символов",
};

export const CONTACT_VALIDATION_TYPE_OPTIONS: SelectOption[] = (
  Object.entries(CONTACT_VALIDATION_TYPE_LABELS) as Array<
    [ContactValidationType, string]
  >
).map(([value, label]) => ({ value, label }));

export interface ContactTypeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialValues?: {
    code: string;
    name: string;
    validation_type: ContactValidationType;
  };
  submitLabel?: string;
  loading?: boolean;
  onSubmit: (values: {
    code: string;
    name: string;
    validation_type: ContactValidationType;
  }) => void;
}

export function ContactTypeModal({
  open,
  onOpenChange,
  title = "Тип контакта",
  initialValues,
  submitLabel = "Сохранить",
  loading = false,
  onSubmit,
}: ContactTypeModalProps) {
  const [code, setCode] = React.useState(initialValues?.code ?? "");
  const [name, setName] = React.useState(initialValues?.name ?? "");
  const [validationType, setValidationType] =
    React.useState<ContactValidationType>(
      initialValues?.validation_type ?? "string_255",
    );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setCode(initialValues?.code ?? "");
      setName(initialValues?.name ?? "");
      setValidationType(initialValues?.validation_type ?? "string_255");
      setErrorMsg(null);
    }
  }, [open, initialValues]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedName = name.trim();
    if (!trimmedCode || !trimmedName) {
      setErrorMsg("Заполните код и название.");
      return;
    }
    onSubmit({
      code: trimmedCode,
      name: trimmedName,
      validation_type: validationType,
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
          Укажите код, название и правило проверки значения для типа контакта.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Код"
            required
            maxLength={32}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Например, PHONE"
          />
          <Input
            label="Название"
            required
            maxLength={255}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Телефон"
          />
          <Input
            label="Тип валидации"
            fieldType="select"
            required
            value={validationType}
            onChange={(e) =>
              setValidationType(e.target.value as ContactValidationType)
            }
            options={CONTACT_VALIDATION_TYPE_OPTIONS}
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
