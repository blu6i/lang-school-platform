import * as React from "react";
import { AlertTriangle, Search, X } from "lucide-react";
import {
  Button,
  Checkbox,
  type Classroom,
  type ClassroomEquipment,
  cn,
  DateRangePicker,
  type DateRangeValue,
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

/**
 * Модальное окно просмотра перечня оборудования, закреплённого за аудиторией.
 */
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
                    Код: {item.equipment_code} · Количество: {item.quantity} шт.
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
  floor: number | null;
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

/**
 * Модальное окно создания или редактирования параметров аудитории и её оснащения.
 */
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
  const [floor, setFloor] = React.useState("");
  const [areaSqm, setAreaSqm] = React.useState("");
  const [capacity, setCapacity] = React.useState("12");
  const [selectedEquipment, setSelectedEquipment] = React.useState<number[]>(
    [],
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setName(initialClassroom?.name ?? "");
      setFloor(
        initialClassroom?.floor !== null &&
          initialClassroom?.floor !== undefined
          ? String(initialClassroom.floor)
          : "",
      );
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
    const trimmedFloor = floor.trim();
    let parsedFloor: number | null = null;
    if (trimmedFloor) {
      parsedFloor = Number(trimmedFloor);
      if (!Number.isInteger(parsedFloor)) {
        setErrorMsg("Этаж должен быть целым числом.");
        return;
      }
    }
    onSubmit({
      name: trimmedName,
      floor: parsedFloor,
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Этаж"
              type="number"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              placeholder="2"
            />
            <Input
              label="Площадь (м²)"
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              placeholder="32.5"
            />
            <Input
              label="Посадочных мест"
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

/**
 * Модальное окно предупреждения о невозможности ремонта или удаления аудитории с группами.
 */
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

/**
 * Форматирует локальную дату в строку формата ДД.ММ.ГГГГ.
 *
 * @param date Локальная дата.
 */
function formatLocalDateRu(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
}

/**
 * Разбирает строку даты ДД.ММ.ГГГГ в объект Date на начало или конец локальных суток.
 *
 * @param value Строка даты в формате ДД.ММ.ГГГГ.
 * @param endOfDay Если true, устанавливает время 23:59:59, иначе 00:00:00.
 */
function parseRuDateToLocalBounds(
  value: string,
  endOfDay: boolean,
): Date | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const dt = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59)
    : new Date(year, month - 1, day, 0, 0, 0);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

/**
 * Модальное окно вывода кабинета на ремонт или техобслуживание с указанием периода.
 */
export function ClassroomRepairConfirmModal({
  open,
  onOpenChange,
  classroom,
  loading = false,
  onSubmit,
}: ClassroomRepairConfirmModalProps) {
  const [dateRange, setDateRange] = React.useState<DateRangeValue>({
    start: null,
    end: null,
  });
  const [description, setDescription] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      const today = new Date();
      const nextWeek = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + 7,
      );
      setDateRange({ start: today, end: nextWeek });
      setDescription("");
      setErrorMsg(null);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateRange.start || !dateRange.end) {
      setErrorMsg("Укажите период недоступности.");
      return;
    }
    const startDate = new Date(
      dateRange.start.getFullYear(),
      dateRange.start.getMonth(),
      dateRange.start.getDate(),
      0,
      0,
      0,
      0,
    );
    const endDate = new Date(
      dateRange.end.getFullYear(),
      dateRange.end.getMonth(),
      dateRange.end.getDate(),
      23,
      59,
      59,
      999,
    );
    if (endDate <= startDate) {
      setErrorMsg("Дата окончания должна быть не раньше даты начала.");
      return;
    }
    onSubmit({
      unavailable_from: startDate.toISOString(),
      unavailable_to: endDate.toISOString(),
      description: description.trim() || "Плановый ремонт",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(540px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Вывод кабинета на ремонт / ТО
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
          Кабинет <strong>{classroom?.name}</strong> будет недоступен для
          бронирования в указанный период.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DateRangePicker
            label="Период:"
            showClear={false}
            value={dateRange}
            onChange={(next) => {
              setDateRange(next);
              setErrorMsg(null);
            }}
          />
          <Textarea
            label="Причина / комментарий"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Например, плановая профилактика проектора и замена фильтра..."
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

export interface SelectedEquipmentItem {
  equipment_type: number;
  quantity: number;
}

export interface ClassroomEquipmentSelectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  equipmentOptions: ClassroomEquipment[];
  initialItems?: SelectedEquipmentItem[];
  loading?: boolean;
  onConfirm: (items: SelectedEquipmentItem[]) => void;
}

/**
 * Модальное окно выбора инвентаря из справочника с указанием количества единиц.
 */
export function ClassroomEquipmentSelectModal({
  open,
  onOpenChange,
  equipmentOptions,
  initialItems = [],
  loading = false,
  onConfirm,
}: ClassroomEquipmentSelectModalProps) {
  const [search, setSearch] = React.useState("");
  const [selectedMap, setSelectedMap] = React.useState<Map<number, number>>(
    () => new Map(),
  );

  React.useEffect(() => {
    if (open) {
      setSearch("");
      const next = new Map<number, number>();
      for (const item of initialItems) {
        next.set(item.equipment_type, Math.max(1, item.quantity || 1));
      }
      setSelectedMap(next);
    }
  }, [open, initialItems]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return equipmentOptions;
    return equipmentOptions.filter(
      (eq) =>
        eq.name.toLowerCase().includes(q) || eq.code.toLowerCase().includes(q),
    );
  }, [equipmentOptions, search]);

  const toggleId = (id: number) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.set(id, 1);
      }
      return next;
    });
  };

  const setQty = (id: number, raw: string) => {
    const num = Math.max(1, Number(raw) || 1);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      next.set(id, num);
      return next;
    });
  };

  const selectedItems = React.useMemo<SelectedEquipmentItem[]>(
    () =>
      Array.from(selectedMap.entries()).map(([equipment_type, quantity]) => ({
        equipment_type,
        quantity,
      })),
    [selectedMap],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-3.5 rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6 shadow-[0px_12px_32px_0px_rgba(26,31,43,0.12)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle,#ebe8df)] pb-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Добавить инвентарь из списка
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

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по наименованию или коду..."
          leadingIcon={
            <Search className="size-4 text-[var(--text-muted,#718096)]" />
          }
        />

        <div className="flex max-h-[300px] flex-col overflow-y-auto rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-white">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
              Оборудование не найдено.
            </p>
          ) : (
            filtered.map((eq, idx) => {
              const checked = selectedMap.has(eq.id);
              const qty = selectedMap.get(eq.id) ?? 1;
              return (
                <div
                  key={eq.id}
                  onClick={() => toggleId(eq.id)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition-colors",
                    idx < filtered.length - 1 &&
                      "border-b border-[var(--border-subtle,#ebe8df)]",
                    checked
                      ? "bg-[#f5fbf8]"
                      : "hover:bg-[var(--surface-card-subtle,#faf9f5)]",
                  )}
                >
                  <div
                    className="flex min-w-0 flex-1 items-center gap-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleId(eq.id)}
                    />
                    <div
                      className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5"
                      onClick={() => toggleId(eq.id)}
                    >
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                        {eq.name}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted,#718096)]">
                        Код: {eq.code}
                      </span>
                    </div>
                  </div>
                  {checked && (
                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Input
                        type="number"
                        min={1}
                        max={999}
                        value={String(qty)}
                        onChange={(e) => setQty(eq.id, e.target.value)}
                        containerClassName="w-[74px]"
                        aria-label={`Количество ${eq.name}`}
                      />
                      <span className="text-[12px] text-[var(--text-muted,#718096)]">
                        шт.
                      </span>
                    </div>
                  )}
                  <StatusBadge
                    status="active"
                    label="Исправно"
                    showLeadingIcon={false}
                  />
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-[13px] font-medium text-[var(--text-muted,#718096)]">
            Выбрано: {selectedItems.length}
          </span>
          <div className="flex items-center gap-2">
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
              variant="primary"
              size="md"
              loading={loading}
              onClick={() => onConfirm(selectedItems)}
            >
              Добавить выбранные
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
