import * as React from "react";
import { AlertTriangle, X } from "lucide-react";
import {
  Button,
  Checkbox,
  type Classroom,
  type ClassroomEquipment,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
  IconButton,
  Input,
  StatusBadge,
  Textarea,
} from "@lang-school/shared";

export interface ClassroomInventoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classroom: Classroom | null;
}

export function ClassroomInventoryModal({
  open,
  onOpenChange,
  classroom,
}: ClassroomInventoryModalProps) {
  const items = classroom?.equipment_items ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Оборудование — {classroom?.name ?? ""}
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
          Полный перечень оснащения аудитории и его техническое состояние.
        </p>

        {items.length === 0 ? (
          <p className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
            Оборудование для этого кабинета не закреплено.
          </p>
        ) : (
          <div className="flex max-h-[320px] flex-col gap-3 overflow-y-auto pr-0.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                    {item.equipment_name}
                  </span>
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Код: {item.equipment_code}
                  </span>
                </div>
                <StatusBadge
                  status="active"
                  label="Исправно"
                  showLeadingIcon={false}
                />
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="mt-0 flex items-center justify-end pt-1 sm:space-x-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Закрыть
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface ClassroomFormValues {
  name: string;
  area_sqm: string | null;
  capacity: number;
  equipment_type_ids: number[];
}

export interface ClassroomFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  submitLabel?: string;
  initialClassroom?: Classroom | null;
  equipmentOptions: ClassroomEquipment[];
  loading?: boolean;
  onSubmit: (values: ClassroomFormValues) => void;
}

export function ClassroomFormModal({
  open,
  onOpenChange,
  title = "Создание кабинета",
  submitLabel = "Сохранить",
  initialClassroom,
  equipmentOptions,
  loading = false,
  onSubmit,
}: ClassroomFormModalProps) {
  const [name, setName] = React.useState("");
  const [areaSqm, setAreaSqm] = React.useState("");
  const [capacity, setCapacity] = React.useState("12");
  const [selectedEquipment, setSelectedEquipment] = React.useState<number[]>(
    [],
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setName(initialClassroom?.name ?? "");
      setAreaSqm(initialClassroom?.area_sqm ?? "");
      setCapacity(
        initialClassroom ? String(initialClassroom.capacity) : "12",
      );
      setSelectedEquipment(
        (initialClassroom?.equipment_items ?? []).map(
          (item) => item.equipment_type,
        ),
      );
      setErrorMsg(null);
    }
  }, [open, initialClassroom]);

  const toggleEquipment = (id: number) => {
    setSelectedEquipment((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg("Укажите номер и название кабинета.");
      return;
    }
    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setErrorMsg("Укажите корректную вместимость (целое число от 1).");
      return;
    }
    const trimmedArea = areaSqm.trim().replace(",", ".");
    if (trimmedArea) {
      const parsedArea = Number(trimmedArea);
      if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
        setErrorMsg("Площадь должна быть положительным числом.");
        return;
      }
    }
    onSubmit({
      name: trimmedName,
      area_sqm: trimmedArea || null,
      capacity: parsedCapacity,
      equipment_type_ids: selectedEquipment,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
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
          Укажите параметры аудитории и выберите доступное оборудование.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Номер и название кабинета"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Каб. 204 «Лондон»"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Площадь (м²)"
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              placeholder="Например, 32.5"
            />
            <Input
              label="Вместимость (мест)"
              required
              type="number"
              min={1}
              max={500}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="12"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[12px] font-medium text-[var(--text-secondary,#4a5568)]">
              Оснащение кабинета
            </span>
            {equipmentOptions.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted,#718096)]">
                В справочнике пока нет доступного оборудования.
              </p>
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-2.5 pt-0.5">
                {equipmentOptions.map((eq) => (
                  <Checkbox
                    key={eq.id}
                    label={eq.name}
                    checked={selectedEquipment.includes(eq.id)}
                    onCheckedChange={() => toggleEquipment(eq.id)}
                  />
                ))}
              </div>
            )}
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

export interface ClassroomBlockedActionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classroom: Classroom | null;
  actionLabel?: string;
}

export function ClassroomBlockedActionModal({
  open,
  onOpenChange,
  classroom,
  actionLabel = "вывести кабинет на ремонт",
}: ClassroomBlockedActionModalProps) {
  const groupsCount = classroom?.groups_count ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Невозможно {actionLabel}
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

        <div className="flex items-start gap-3 rounded-[10px] border border-[var(--status-canceled-fg,#c0392b)]/25 bg-[var(--status-canceled-bg,#fdf2f2)] px-4 py-3.5 text-[13px] leading-[19px] text-[var(--status-canceled-fg,#c0392b)]">
          <AlertTriangle className="mt-0.5 size-[18px] shrink-0" />
          <span>
            За кабинетом <strong>{classroom?.name}</strong> закреплены учебные
            группы ({groupsCount}). Перенесите занятия в другую аудиторию перед
            выводом на ремонт или удалением.
          </span>
        </div>

        <DialogFooter className="mt-0 flex items-center justify-end pt-1 sm:space-x-0">
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Понятно
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface ClassroomRepairConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classroom: Classroom | null;
  loading?: boolean;
  onSubmit: (values: {
    unavailable_from: string;
    unavailable_to: string;
    description: string;
  }) => void;
}

export function ClassroomRepairConfirmModal({
  open,
  onOpenChange,
  classroom,
  loading = false,
  onSubmit,
}: ClassroomRepairConfirmModalProps) {
  const [dateTo, setDateTo] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      setDateTo(nextWeek.toISOString().slice(0, 10));
      setDescription("");
      setErrorMsg(null);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateTo.trim()) {
      setErrorMsg("Укажите дату окончания ремонта.");
      return;
    }
    const now = new Date();
    const endDate = new Date(`${dateTo}T23:59:59`);
    if (Number.isNaN(endDate.getTime()) || endDate <= now) {
      setErrorMsg("Дата окончания должна быть позже текущего времени.");
      return;
    }
    onSubmit({
      unavailable_from: now.toISOString(),
      unavailable_to: endDate.toISOString(),
      description: description.trim() || "Плановый ремонт",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Вывести кабинет на ремонт?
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
          Кабинет <strong>{classroom?.name}</strong> свободен (активных групп
          нет) и будет недоступен для бронирования.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Дата окончания ремонта"
            required
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <Textarea
            label="Причина / комментарий"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Например, замена проектора или покраска стен..."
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
              Вывести на ремонт
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
