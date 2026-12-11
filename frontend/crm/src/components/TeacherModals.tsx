import * as React from "react";
import { X } from "lucide-react";
import {
  Button,
  type ChangeTeacherStatusPayload,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconButton,
  Input,
  type Language,
  type Level,
  type TeacherListItem,
  type TeacherQualificationInput,
  type TeacherStatus,
  Textarea,
} from "@lang-school/shared";

const STATUS_OPTIONS: Array<{
  value: TeacherStatus;
  label: string;
  description: string;
}> = [
  {
    value: "active",
    label: "Активный",
    description: "Преподаватель работает в штатном режиме и доступен для расписания.",
  },
  {
    value: "vacation",
    label: "В отпуске",
    description: "Плановый отпуск с указанием периода отсутствия.",
  },
  {
    value: "sick_leave",
    label: "На больничном",
    description: "Временная нетрудоспособность с указанием периода.",
  },
  {
    value: "archived",
    label: "В архиве",
    description: "Карточка переведена в архив, сотрудник неактивен.",
  },
];

/**
 * Преобразует ISO-строку даты и времени в значение формата YYYY-MM-DDTHH:MM для input[type=datetime-local].
 *
 * @param iso Дата и время в формате ISO или пустое значение.
 */
function toDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface TeacherStatusModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacherName: string;
  currentStatus: TeacherStatus;
  initialFrom?: string | null;
  initialTo?: string | null;
  initialDescription?: string;
  isSubmitting?: boolean;
  onSubmit: (payload: ChangeTeacherStatusPayload) => void;
}

/**
 * Модальное окно изменения статуса преподавателя с указанием периода отпуска или больничного.
 */
export function TeacherStatusModal({
  open,
  onOpenChange,
  teacherName,
  currentStatus,
  initialFrom,
  initialTo,
  initialDescription,
  isSubmitting = false,
  onSubmit,
}: TeacherStatusModalProps) {
  const [status, setStatus] = React.useState<TeacherStatus>(currentStatus);
  const [unavailableFrom, setUnavailableFrom] = React.useState("");
  const [unavailableTo, setUnavailableTo] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setStatus(currentStatus);
    setUnavailableFrom(toDateTimeLocalInput(initialFrom));
    setUnavailableTo(toDateTimeLocalInput(initialTo));
    setDescription(initialDescription ?? "");
    setError(null);
  }, [open, currentStatus, initialFrom, initialTo, initialDescription]);

  const needsPeriod = status === "vacation" || status === "sick_leave";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsPeriod) {
      if (!unavailableFrom || !unavailableTo) {
        setError("Укажите дату и время начала и окончания отсутствия.");
        return;
      }
      const fromDate = new Date(unavailableFrom);
      const toDate = new Date(unavailableTo);
      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
        setError("Некорректный формат даты.");
        return;
      }
      if (toDate <= fromDate) {
        setError("Дата окончания должна быть позже даты начала.");
        return;
      }
      onSubmit({
        status,
        unavailable_from: fromDate.toISOString(),
        unavailable_to: toDate.toISOString(),
        description: description.trim(),
      });
      return;
    }

    onSubmit({ status });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Изменить статус преподавателя</DialogTitle>
            <DialogDescription>{teacherName}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2.5">
            {STATUS_OPTIONS.map((option) => {
              const selected = status === option.value;
              return (
                <label
                  key={option.value}
                  className={
                    selected
                      ? "flex cursor-pointer items-start gap-3 rounded-[10px] border-2 border-[#2d5a4c] bg-[#ebf5f0]/60 p-3.5 transition-colors"
                      : "flex cursor-pointer items-start gap-3 rounded-[10px] border border-[#ebe8df] bg-white p-3.5 hover:border-[#d9d5ca] transition-colors"
                  }
                >
                  <input
                    type="radio"
                    name="teacher-status"
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      setStatus(option.value);
                      setError(null);
                    }}
                    className="mt-1 h-4 w-4 accent-[#2d5a4c]"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-semibold text-[#1a202c]">
                      {option.label}
                    </span>
                    <span className="text-[12px] text-[#718096]">
                      {option.description}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          {needsPeriod && (
            <div className="flex flex-col gap-3 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Начало периода"
                  required
                  type="datetime-local"
                  value={unavailableFrom}
                  onChange={(e) => setUnavailableFrom(e.target.value)}
                />
                <Input
                  label="Окончание периода"
                  required
                  type="datetime-local"
                  value={unavailableTo}
                  onChange={(e) => setUnavailableTo(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-medium text-[#4a5568]">
                  Комментарий
                </label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Например: плановый отпуск или номер больничного листа"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-[8px] border border-[#e53e3e]/30 bg-[#fff5f5] px-3 py-2 text-[13px] text-[#c53030]">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Сохранение..." : "Применить статус"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface TeacherQualificationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  languages: Language[];
  levels: Level[];
  excludedLanguageIds?: number[];
  initialValue?: TeacherQualificationInput | null;
  isSubmitting?: boolean;
  onSubmit: (payload: TeacherQualificationInput) => void;
}

/**
 * Модальное окно добавления или редактирования языковой компетенции преподавателя.
 */
export function TeacherQualificationModal({
  open,
  onOpenChange,
  title = "Добавить языковую компетенцию",
  languages,
  levels,
  excludedLanguageIds = [],
  initialValue,
  isSubmitting = false,
  onSubmit,
}: TeacherQualificationModalProps) {
  const [languageId, setLanguageId] = React.useState<string>("");
  const [levelId, setLevelId] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);

  const availableLanguages = React.useMemo(
    () =>
      languages.filter(
        (lang) =>
          lang.is_active !== false &&
          (!excludedLanguageIds.includes(lang.id) ||
            lang.id === initialValue?.language),
      ),
    [languages, excludedLanguageIds, initialValue],
  );

  const activeLevels = React.useMemo(
    () => levels.filter((lvl) => lvl.is_active !== false),
    [levels],
  );

  React.useEffect(() => {
    if (!open) return;
    setLanguageId(
      initialValue?.language
        ? String(initialValue.language)
        : availableLanguages[0]
          ? String(availableLanguages[0].id)
          : "",
    );
    setLevelId(
      initialValue?.level
        ? String(initialValue.level)
        : activeLevels[0]
          ? String(activeLevels[0].id)
          : "",
    );
    setError(null);
  }, [open, initialValue, availableLanguages, activeLevels]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedLang = Number(languageId);
    const parsedLevel = Number(levelId);
    if (!parsedLang || !parsedLevel) {
      setError("Выберите язык и уровень владения.");
      return;
    }
    onSubmit({ language: parsedLang, level: parsedLevel });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px]">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              По каждому языку можно указать только один подтверждённый уровень.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <Input
              fieldType="select"
              label="Язык"
              required
              value={languageId}
              onChange={(e) => setLanguageId(e.target.value)}
              options={availableLanguages.map((lang) => ({
                value: String(lang.id),
                label: lang.name,
              }))}
              placeholder="Выберите язык"
            />
            <Input
              fieldType="select"
              label="Уровень"
              required
              value={levelId}
              onChange={(e) => setLevelId(e.target.value)}
              options={activeLevels.map((lvl) => ({
                value: String(lvl.id),
                label: `${lvl.code} — ${lvl.name}`,
              }))}
              placeholder="Выберите уровень"
            />
          </div>

          {availableLanguages.length === 0 && (
            <div className="rounded-[8px] border border-[#ebe8df] bg-[#faf9f5] px-3 py-2 text-[13px] text-[#718096]">
              Все доступные языки уже добавлены этому преподавателю.
            </div>
          )}

          {error && (
            <div className="rounded-[8px] border border-[#e53e3e]/30 bg-[#fff5f5] px-3 py-2 text-[13px] text-[#c53030]">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Отмена
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || availableLanguages.length === 0}
            >
              {isSubmitting ? "Сохранение..." : "Сохранить"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface TeacherQualificationsListModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacher: TeacherListItem | null;
}

/** Модальное окно со всеми языковыми компетенциями и уровнями владения преподавателя. */
export function TeacherQualificationsListModal({
  open,
  onOpenChange,
  teacher,
}: TeacherQualificationsListModalProps) {
  const items = teacher?.qualifications ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Языковые компетенции — {teacher?.full_name ?? ""}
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
          Полный перечень языков и подтверждённых уровней владения преподавателя.
        </p>

        {items.length === 0 ? (
          <p className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
            Языковые компетенции не указаны.
          </p>
        ) : (
          <div className="flex max-h-[320px] flex-col gap-3 overflow-y-auto pr-0.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {item.language_name}
                  </span>
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Уровень: {item.level_name} ({item.level_code})
                  </span>
                </div>
                <span className="inline-flex h-[26px] shrink-0 items-center rounded-full border border-[#ebe8df] bg-white px-2.5 text-[12px] font-semibold text-[#2d5a4c]">
                  {item.level_code}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Закрыть
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
