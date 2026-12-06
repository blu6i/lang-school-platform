import * as React from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

import { figmaIcons } from "../assets/icons";
import { cn } from "../lib/utils";
import { Button, type ButtonProps, IconButton } from "./button";
import {
  CalendarDay,
  type CalendarDayState,
  DatePreset,
  getMonthGridDates,
  isSameCalendarDay,
  RUSSIAN_MONTHS,
  RUSSIAN_WEEKDAYS_SHORT,
} from "./calendar";

export interface DateRangeValue {
  start: Date | null;
  end: Date | null;
}

export interface DateRangePresetOption {
  id: string;
  label: string;
  getRange: () => DateRangeValue;
}

/**
 * Форматирует объект Date в строку формата ДД.ММ.ГГГГ.
 *
 * @param date Исходная дата или пустое значение.
 */
export function formatRuDate(date: Date | null | undefined): string {
  if (!date) return "";
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = date.getFullYear();
  return `${d}.${m}.${y}`;
}

export const DEFAULT_DATE_PRESETS: DateRangePresetOption[] = [
  {
    id: "today",
    label: "Сегодня",
    getRange: () => {
      const now = new Date();
      return { start: now, end: now };
    },
  },
  {
    id: "this_week",
    label: "Эта неделя",
    getRange: () => {
      const now = new Date();
      const dayOffset = (now.getDay() + 6) % 7;
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      return { start, end };
    },
  },
  {
    id: "this_month",
    label: "Этот месяц",
    getRange: () => {
      const now = new Date();
      return {
        start: new Date(now.getFullYear(), now.getMonth(), 1),
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
      };
    },
  },
  {
    id: "last_7_days",
    label: "7 дней",
    getRange: () => {
      const now = new Date();
      return {
        start: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6),
        end: now,
      };
    },
  },
];

/** Возвращает диапазон дат текущей календарной недели (с понедельника по воскресенье). */
export function getCurrentWeekDateRange(): DateRangeValue {
  const now = new Date();
  const dayOffset = (now.getDay() + 6) % 7;
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - dayOffset,
  );
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate() + 6,
  );
  return { start, end };
}

export interface CurrentWeekButtonProps
  extends Omit<ButtonProps, "onClick" | "children"> {
  label?: string;
  onSelectRange?: (range: DateRangeValue) => void;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
}

/** Кнопка быстрого выбора диапазона текущей календарной недели. */
export function CurrentWeekButton({
  label = "Текущая неделя",
  onSelectRange,
  onClick,
  variant = "secondary",
  size = "md",
  type = "button",
  ...props
}: CurrentWeekButtonProps) {
  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      onClick={(e) => {
        onSelectRange?.(getCurrentWeekDateRange());
        onClick?.(e);
      }}
      {...props}
    >
      {label}
    </Button>
  );
}

export interface DateRangePickerProps {
  label?: string;
  value?: DateRangeValue;
  onChange?: (range: DateRangeValue) => void;
  presets?: DateRangePresetOption[];
  helperText?: string;
  error?: string;
  disabled?: boolean;
  readOnly?: boolean;
  showClear?: boolean;
  className?: string;
}

/** Поле выбора диапазона дат с всплывающим календарём и набором быстрых пресетов. */
export function DateRangePicker({
  label = "Период:",
  value = { start: null, end: null },
  onChange,
  presets = DEFAULT_DATE_PRESETS,
  helperText,
  error,
  disabled = false,
  readOnly = false,
  showClear = true,
  className,
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [draftRange, setDraftRange] = React.useState<DateRangeValue>(value);
  const [activePresetId, setActivePresetId] = React.useState<string | null>(null);
  const [viewDate, setViewDate] = React.useState<Date>(
    () => value.start ?? new Date(),
  );

  const containerRef = React.useRef<HTMLDivElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const [coords, setCoords] = React.useState<{ top: number; left: number } | null>(
    null,
  );

  React.useEffect(() => {
    setDraftRange(value);
  }, [value]);

  const updatePosition = React.useCallback(() => {
    if (!isOpen || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const popoverWidth = popoverRef.current?.offsetWidth ?? 380;
    const popoverHeight = popoverRef.current?.offsetHeight ?? 420;
    const gap = 8;

    // Открываем календарь вверх, если снизу не хватает места, и зажимаем в пределах окна
    const openUp =
      rect.bottom + gap + popoverHeight > window.innerHeight - 8 &&
      rect.top - gap - popoverHeight >= 8;

    const top = openUp
      ? Math.max(8, rect.top - popoverHeight - gap)
      : Math.max(
          8,
          Math.min(window.innerHeight - popoverHeight - 8, rect.bottom + gap),
        );

    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - popoverWidth - 8),
    );

    setCoords({ top, left });
  }, [isOpen]);

  React.useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [isOpen, viewDate, presets.length, updatePosition]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const today = React.useMemo(() => new Date(), []);
  const days = React.useMemo(() => getMonthGridDates(year, month), [year, month]);

  const hasSelection = Boolean(value.start || value.end);
  const isInteractive = !disabled && !readOnly;

  const handleDayClick = (dateObj: Date) => {
    setActivePresetId(null);
    if (!draftRange.start || (draftRange.start && draftRange.end)) {
      setDraftRange({ start: dateObj, end: null });
    } else if (dateObj < draftRange.start) {
      setDraftRange({ start: dateObj, end: draftRange.start });
    } else {
      setDraftRange({ start: draftRange.start, end: dateObj });
    }
  };

  const handleApply = () => {
    onChange?.(draftRange);
    setIsOpen(false);
  };

  const handleCancel = () => {
    setDraftRange(value);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    const empty = { start: null, end: null };
    setDraftRange(empty);
    setActivePresetId(null);
    onChange?.(empty);
  };

  const triggerClasses = cn(
    "flex h-[40px] w-[178px] items-center justify-between gap-2 rounded-[8px] px-[12px] text-[14px] leading-normal transition-all",
    disabled
      ? "bg-[var(--status-completed-bg,#f3f4f6)] border border-[var(--border-subtle,#ebe8df)] text-[var(--text-muted,#718096)] opacity-85 cursor-not-allowed"
      : readOnly
        ? "bg-[var(--surface-card-subtle,#faf9f5)] border border-[var(--border-subtle,#ebe8df)] text-[var(--text-primary,#1a202c)] cursor-default"
        : error
          ? "bg-[var(--surface-input,white)] border-[1.5px] border-[var(--status-canceled-fg,#c0392b)] shadow-[0px_0px_0px_3px_rgba(192,57,43,0.12)] cursor-pointer"
          : isOpen
            ? "bg-[var(--surface-input,white)] border-2 border-[var(--border-focus,#2d5a4c)] shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)] cursor-pointer"
            : "bg-[var(--surface-input,white)] border border-[var(--border-input,#d9d5ca)] hover:border-[var(--text-muted,#718096)] cursor-pointer",
  );

  return (
    <div ref={containerRef} className={cn("relative inline-flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center gap-[12px]">
        {label && (
          <span className="text-[13px] font-medium leading-normal text-[var(--text-secondary,#4a5568)] whitespace-nowrap">
            {label}
          </span>
        )}

        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            disabled={disabled}
            onClick={() => isInteractive && setIsOpen((prev) => !prev)}
            className={triggerClasses}
          >
            <span className="flex min-w-0 flex-1 items-center gap-[6px] overflow-hidden">
              <img
                src={figmaIcons.inputDate}
                alt=""
                className="size-[15px] shrink-0"
                aria-hidden="true"
              />
              <span
                className={cn(
                  "truncate text-[14px] font-normal",
                  value.start
                    ? "text-[var(--text-primary,#1a202c)]"
                    : "text-[var(--text-muted,#718096)]",
                )}
              >
                {value.start ? formatRuDate(value.start) : "Дата начала"}
              </span>
            </span>
            <img
              src={figmaIcons.chevronDown}
              alt=""
              className={cn(
                "size-[14px] shrink-0 transition-transform",
                isOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>

          <span className="text-[13px] font-medium leading-normal text-[var(--text-muted,#718096)] whitespace-nowrap">
            —
          </span>

          <button
            type="button"
            disabled={disabled}
            onClick={() => isInteractive && setIsOpen((prev) => !prev)}
            className={triggerClasses}
          >
            <span className="flex min-w-0 flex-1 items-center gap-[6px] overflow-hidden">
              <img
                src={figmaIcons.inputDate}
                alt=""
                className="size-[15px] shrink-0"
                aria-hidden="true"
              />
              <span
                className={cn(
                  "truncate text-[14px] font-normal",
                  value.end
                    ? "text-[var(--text-primary,#1a202c)]"
                    : "text-[var(--text-muted,#718096)]",
                )}
              >
                {value.end ? formatRuDate(value.end) : "Дата окончания"}
              </span>
            </span>
            <img
              src={figmaIcons.chevronDown}
              alt=""
              className={cn(
                "size-[14px] shrink-0 transition-transform",
                isOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>

          {showClear && hasSelection && isInteractive && (
            <IconButton
              variant="secondary"
              size="sm"
              aria-label="Сбросить период"
              onClick={handleClear}
              icon={<X className="size-3.5" />}
            />
          )}
        </div>
      </div>

      {(error || helperText) && (
        <div className="flex items-center gap-1.5 text-[12px] leading-[16px]">
          {error && (
            <AlertCircle className="size-3.5 shrink-0 text-[var(--status-canceled-fg,#c0392b)]" />
          )}
          <span
            className={
              error
                ? "text-[var(--status-canceled-fg,#c0392b)]"
                : "text-[var(--text-muted,#718096)]"
            }
          >
            {error ?? helperText}
          </span>
        </div>
      )}

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: coords?.top ?? -9999,
              left: coords?.left ?? -9999,
              zIndex: 60,
              visibility: coords ? "visible" : "hidden",
            }}
            className="max-h-[calc(100vh-16px)] w-[380px] max-w-[calc(100vw-16px)] overflow-y-auto rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-4 shadow-[0px_12px_28px_rgba(26,32,44,0.12)]"
          >
          {presets.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <DatePreset
                  key={preset.id}
                  label={preset.label}
                  selected={activePresetId === preset.id}
                  onClick={() => {
                    const nextRange = preset.getRange();
                    setDraftRange(nextRange);
                    setActivePresetId(preset.id);
                    if (nextRange.start) {
                      setViewDate(nextRange.start);
                    }
                  }}
                />
              ))}
            </div>
          )}

          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              aria-label="Предыдущий месяц"
              className="inline-flex size-7 items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
              {RUSSIAN_MONTHS[month]} {year}
            </span>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              aria-label="Следующий месяц"
              className="inline-flex size-7 items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 text-center">
            {RUSSIAN_WEEKDAYS_SHORT.map((wd) => (
              <span
                key={wd}
                className="py-1 text-[11px] font-medium text-[var(--text-muted,#718096)]"
              >
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1">
            {days.map((dateObj) => {
              const isOutside = dateObj.getMonth() !== month;
              const isCurrentDay = isSameCalendarDay(dateObj, today);
              const isStart = isSameCalendarDay(dateObj, draftRange.start);
              const isEnd = isSameCalendarDay(dateObj, draftRange.end);
              const isBetween =
                Boolean(draftRange.start && draftRange.end) &&
                dateObj > draftRange.start! &&
                dateObj < draftRange.end!;

              let dayState: CalendarDayState = "default";
              if (isStart && isEnd) dayState = "selected-single";
              else if (isStart) dayState = "selected-start";
              else if (isEnd) dayState = "selected-end";
              else if (isBetween) dayState = "selected-middle";
              else if (isOutside) dayState = "outside";
              else if (isCurrentDay) dayState = "today";

              return (
                <div key={dateObj.toISOString()} className="flex justify-center">
                  <CalendarDay
                    day={dateObj.getDate()}
                    state={dayState}
                    isToday={isCurrentDay}
                    onClick={() => handleDayClick(dateObj)}
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--border-subtle,#ebe8df)] pt-3">
            <Button variant="secondary" size="sm" onClick={handleCancel}>
              Отмена
            </Button>
            <Button variant="primary" size="sm" onClick={handleApply}>
              Применить
            </Button>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
