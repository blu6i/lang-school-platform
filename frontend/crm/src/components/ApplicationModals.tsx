import * as React from "react";
import { AlertCircle, Check, X } from "lucide-react";

import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconButton,
  Input,
  StatusBadge,
  type StatusBadgeStatus,
  type StudyGroupItem,
  parseRuDateToIso,
  useRelationTypes,
} from "@lang-school/shared";

export interface SubjectOption {
  id: number;
  fullName: string;
  isChild: boolean;
  subtitle: string;
}

/**
 * Формирует две заглавные буквы инициалов из полного имени.
 *
 * @param fullName Полное имя клиента или ученика.
 */
function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return fullName.slice(0, 2).toUpperCase() || "КЛ";
}

/* 1. Modal / Создать профиль ученика (169:3078) */
export interface CreateClientConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fullName: string;
  phone: string;
  email: string;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения создания карточки ученика из заявки.
 */
export function CreateClientConfirmModal({
  open,
  onOpenChange,
  fullName,
  phone,
  email,
  loading = false,
  onConfirm,
}: CreateClientConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Создать профиль ученика?
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <p className="text-[14px] text-[var(--text-secondary,#4a5568)]">
          На основе данных заявки будет создана карточка ученика в клиентской
          базе:
        </p>

        <div className="space-y-1.5 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-4">
          <p className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
            {fullName || "Без имени"}
          </p>
          <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
            Телефон: {phone || "—"}
          </p>
          <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
            Почта: {email || "—"}
          </p>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            variant="primary"
            size="md"
            loading={loading}
            onClick={onConfirm}
          >
            Создать профиль
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* 2. Modal / Добавить ребёнка (257:2905) */
export interface AddChildModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentFullName: string;
  loading?: boolean;
  error?: string | null;
  onSubmit: (payload: {
    last_name: string;
    first_name: string;
    middle_name: string;
    birth_date: string;
    relation_type_id: number;
  }) => void;
}

/**
 * Модальное окно добавления ребёнка к профилю клиента в заявке.
 */
export function AddChildModal({
  open,
  onOpenChange,
  parentFullName,
  loading = false,
  error = null,
  onSubmit,
}: AddChildModalProps) {
  const relationTypes = useRelationTypes();

  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [relationTypeId, setRelationTypeId] = React.useState("");
  const [localError, setLocalError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setLastName("");
      setFirstName("");
      setMiddleName("");
      setBirthDate("");
      setRelationTypeId("");
      setLocalError(null);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const isoBirth = parseRuDateToIso(birthDate);
    if (!lastName.trim() || !firstName.trim() || !isoBirth || !relationTypeId) {
      setLocalError(
        "Заполните фамилию, имя, дату рождения (ДД.ММ.ГГГГ) и степень родства.",
      );
      return;
    }

    onSubmit({
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      birth_date: isoBirth,
      relation_type_id: Number(relationTypeId),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Добавить ребёнка
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
          Ребёнок будет привязан к профилю клиента ({parentFullName}).
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <Input
            label="Фамилия"
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Иванов"
          />
          <Input
            label="Имя"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Артём"
          />
          <Input
            label="Отчество"
            value={middleName}
            onChange={(e) => setMiddleName(e.target.value)}
            placeholder="Иванович"
          />
          <Input
            label="Дата рождения"
            required
            fieldType="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            supportingText="Формат: ДД.ММ.ГГГГ"
          />
          <Input
            label="Кем приходится представитель"
            required
            fieldType="select"
            value={relationTypeId}
            onChange={(e) => setRelationTypeId(e.target.value)}
            options={(relationTypes.data ?? []).map((rt) => ({
              value: String(rt.id),
              label: rt.name,
            }))}
          />

          {(localError || error) && (
            <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
              {localError ?? error}
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button type="submit" variant="primary" size="md" loading={loading}>
              Добавить ребёнка
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* 3. Modal / Выбор субъекта для зачисления (257:3013) */
export interface SubjectSelectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjects: SubjectOption[];
  selectedSubjectId: number | null;
  onSelect: (subject: SubjectOption) => void;
}

/**
 * Модальное окно выбора субъекта (клиента или его ребёнка) для зачисления.
 */
export function SubjectSelectModal({
  open,
  onOpenChange,
  subjects,
  selectedSubjectId,
  onSelect,
}: SubjectSelectModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[540px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Выбор субъекта для зачисления
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <div className="flex flex-col gap-2.5">
          {subjects.map((subj) => {
            const isSelected = subj.id === selectedSubjectId;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => {
                  onSelect(subj);
                  onOpenChange(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-[10px] border p-3 text-left transition-all cursor-pointer",
                  isSelected
                    ? "border-2 border-[var(--brand-primary,#2d5a4c)] bg-[var(--status-live-bg,#ebf5f0)]/40"
                    : "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] hover:bg-[var(--surface-hover,#f1efea)]/50",
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary,#2d5a4c)] text-[12px] font-semibold text-white">
                    {getInitials(subj.fullName)}
                  </div>
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                      {subj.fullName}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted,#718096)]">
                      {subj.subtitle}
                    </p>
                  </div>
                </div>
                {isSelected && <StatusBadge status="active" label="Текущий" />}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* 4. Modal / Зачислить в группу (169:3116) */
export interface ConfirmEnrollModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: SubjectOption | null;
  applicantName: string;
  group: StudyGroupItem | null;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения зачисления выбранного субъекта в учебную группу.
 */
export function ConfirmEnrollModal({
  open,
  onOpenChange,
  subject,
  applicantName,
  group,
  loading = false,
  onConfirm,
}: ConfirmEnrollModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[588px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Подтвердить зачисление в группу?
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <p className="text-[14px] text-[var(--text-secondary,#4a5568)]">
          Проверьте выбранного субъекта и параметры учебной группы перед
          зачислением:
        </p>

        {subject && (
          <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary,#2d5a4c)] text-[12px] font-semibold text-white">
                {getInitials(subject.fullName)}
              </div>
              <div>
                <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                  {subject.fullName}
                </p>
                <p className="text-[12px] text-[var(--text-muted,#718096)]">
                  Заявитель: {applicantName}
                </p>
              </div>
            </div>
            <StatusBadge
              status={subject.isChild ? "open_set" : "draft"}
              showLeadingIcon={false}
              label={subject.subtitle}
            />
          </div>
        )}

        {group && (
          <div className="flex items-center justify-between gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-4">
            <div className="space-y-1">
              <p className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
                {group.name}
                {group.language_name ? ` · ${group.language_name}` : ""}
              </p>
              <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                Преподаватель: {group.teacher_name ?? "Не назначен"} ·
                Аудитория: {group.classroom_name ?? "Не указана"}
              </p>
              <p className="text-[12px] text-[var(--text-muted,#718096)]">
                Расписание: {group.schedule_summary || "Не задано"}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] text-[var(--text-muted,#718096)]">
                Заполняемость
              </p>
              <p className="text-[14px] font-semibold text-[var(--brand-primary,#2d5a4c)]">
                {group.enrolled_count} / {group.capacity} →{" "}
                {Math.min(group.capacity, group.enrolled_count + 1)} /{" "}
                {group.capacity} мест
              </p>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 pt-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            variant="primary"
            size="md"
            loading={loading}
            onClick={onConfirm}
          >
            Зачислить в группу
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* 5. Modal / Создать копию заявления (169:3169) */
export interface DuplicateApplicationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения создания копии заявления.
 */
export function DuplicateApplicationModal({
  open,
  onOpenChange,
  loading = false,
  onConfirm,
}: DuplicateApplicationModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Создать копию заявления?
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <p className="text-[14px] leading-[1.5] text-[var(--text-secondary,#4a5568)]">
          Будет создана новая заявка со статусом «Новый» и скопированными
          контактными и учебными данными без истории изменений.
        </p>

        <DialogFooter className="gap-2 pt-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            variant="primary"
            size="md"
            loading={loading}
            onClick={onConfirm}
          >
            Создать копию
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* 6. Modal / Сохранить статус и заметки (169:3027) */
export interface SaveStatusConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previousStatusLabel: string;
  previousBadgeStatus: StatusBadgeStatus;
  newStatusLabel: string;
  newBadgeStatus: StatusBadgeStatus;
  isStatusChanged: boolean;
  isOnHold?: boolean;
  note: string;
  loading?: boolean;
  onConfirm: (releaseLock: boolean) => void;
}

/**
 * Модальное окно подтверждения сохранения статуса, заметки и режима блокировки заявки.
 */
export function SaveStatusConfirmModal({
  open,
  onOpenChange,
  previousStatusLabel,
  previousBadgeStatus,
  newStatusLabel,
  newBadgeStatus,
  isStatusChanged,
  isOnHold = false,
  note,
  loading = false,
  onConfirm,
}: SaveStatusConfirmModalProps) {
  const [releaseLock, setReleaseLock] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setReleaseLock(false);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(480px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold leading-[24px] text-[var(--text-primary,#1a202c)]">
            Сохранить статус и заметку?
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <div className="flex items-center gap-2.5">
          <StatusBadge status={previousBadgeStatus} label={previousStatusLabel} />
          {isStatusChanged && (
            <>
              <span
                className="text-[14px] font-medium leading-[18px] text-[var(--text-muted,#718096)]"
                aria-hidden="true"
              >
                →
              </span>
              <StatusBadge status={newBadgeStatus} label={newStatusLabel} />
            </>
          )}
        </div>

        {note && (
          <div className="space-y-1 rounded-[8px] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3">
            <p className="text-[11px] font-medium leading-[14px] text-[var(--text-muted,#718096)]">
              Прикреплённая заметка
            </p>
            <p className="text-[13px] leading-[18px] text-[var(--text-primary,#1a202c)]">
              {note}
            </p>
          </div>
        )}

        {isOnHold && (
          <div className="flex flex-col gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-4">
            <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
              Продолжить работу с заявкой или освободить её?
            </p>
            <div className="flex flex-col gap-2.5">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-[8px] border px-3.5 py-3 transition-colors ${
                  !releaseLock
                    ? "border-[var(--brand-primary,#2d5a4c)] bg-[var(--surface-card-base,white)]"
                    : "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]/60 hover:bg-[var(--surface-card-base,white)]"
                }`}
              >
                <input
                  type="radio"
                  name="on_hold_lock_action"
                  checked={!releaseLock}
                  onChange={() => setReleaseLock(false)}
                  className="mt-1 accent-[var(--brand-primary,#2d5a4c)]"
                />
                <div className="flex flex-col gap-0.5">
                  <p className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                    Продолжить работать с текущей заявкой
                  </p>
                  <p className="text-[12px] leading-[17px] text-[var(--text-muted,#718096)]">
                    Заявка останется закреплённой за вами для редактирования.
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-[8px] border px-3.5 py-3 transition-colors ${
                  releaseLock
                    ? "border-[var(--brand-primary,#2d5a4c)] bg-[var(--surface-card-base,white)]"
                    : "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]/60 hover:bg-[var(--surface-card-base,white)]"
                }`}
              >
                <input
                  type="radio"
                  name="on_hold_lock_action"
                  checked={releaseLock}
                  onChange={() => setReleaseLock(true)}
                  className="mt-1 accent-[var(--brand-primary,#2d5a4c)]"
                />
                <div className="flex flex-col gap-0.5">
                  <p className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                    Освободить работу с заявкой
                  </p>
                  <p className="text-[12px] leading-[17px] text-[var(--text-muted,#718096)]">
                    Блокировка будет снята, и другой сотрудник сможет взять заявку.
                  </p>
                </div>
              </label>
            </div>
          </div>
        )}

        <DialogFooter className="mt-0 flex items-center justify-end gap-2.5 pt-1 sm:space-x-0">
          <Button
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            variant="primary"
            size="md"
            loading={loading}
            onClick={() => onConfirm(isOnHold ? releaseLock : false)}
            leadingIcon={<Check className="size-5" />}
          >
            Подтвердить и сохранить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface SwitchApplicationConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetApplicationId: number | null;
  hasUnsavedChanges: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения перехода к другой заявке с учётом несохранённых изменений.
 */
export function SwitchApplicationConfirmModal({
  open,
  onOpenChange,
  targetApplicationId,
  hasUnsavedChanges,
  onConfirm,
}: SwitchApplicationConfirmModalProps) {
  if (!targetApplicationId) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(460px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            {hasUnsavedChanges
              ? "Несохранённые изменения"
              : `Перейти к заявке № ${targetApplicationId}?`}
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

        {hasUnsavedChanges ? (
          <div className="flex items-start gap-3 rounded-[8px] bg-[var(--status-warning-bg,#fdf6ed)] px-[14px] py-3">
            <AlertCircle className="mt-0.5 size-[18px] shrink-0 text-[#b45309]" />
            <p className="text-[13px] leading-[19px] text-[var(--text-primary,#1a202c)]">
              В текущей заявке есть несохранённые изменения. При переходе к
              заявке № {targetApplicationId} они будут потеряны. Продолжить?
            </p>
          </div>
        ) : (
          <p className="text-[14px] leading-5 text-[var(--text-secondary,#4a5568)]">
            Вы перейдёте к просмотру заявки № {targetApplicationId}.
          </p>
        )}

        <DialogFooter className="gap-2.5 pt-1">
          <Button
            variant="ghost"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            {hasUnsavedChanges ? "Остаться" : "Отмена"}
          </Button>
          <Button
            variant={hasUnsavedChanges ? "danger" : "primary"}
            size="md"
            onClick={onConfirm}
          >
            {hasUnsavedChanges ? "Перейти без сохранения" : "Перейти"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
