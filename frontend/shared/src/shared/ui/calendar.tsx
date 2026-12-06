import * as React from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";

import { cn } from "../lib/utils";
import { Button } from "./button";

export const RUSSIAN_MONTHS = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
] as const;

export const RUSSIAN_WEEKDAYS_SHORT = [
  "Пн",
  "Вт",
  "Ср",
  "Чт",
  "Пт",
  "Сб",
  "Вс",
] as const;

export type CalendarDayState =
  | "default"
  | "today"
  | "selected-start"
  | "selected-middle"
  | "selected-end"
  | "selected-single"
  | "disabled"
  | "outside";

export interface CalendarDayProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  day: number | string;
  state?: CalendarDayState;
  isToday?: boolean;
}

/** Кнопка одного дня в сетке календаря с отображением состояния выбора и текущего дня. */
export function CalendarDay({
  day,
  state = "default",
  isToday = false,
  disabled,
  className,
  ...props
}: CalendarDayProps) {
  const isDisabled = disabled || state === "disabled";

  return (
    <button
      type="button"
      disabled={isDisabled}
      className={cn(
        "inline-flex size-[36px] items-center justify-center text-[13px] transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)]",
        state === "default" &&
          "rounded-[8px] font-normal text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer",
        state === "today" &&
          "rounded-[8px] border border-[var(--brand-primary,#2d5a4c)] font-semibold text-[var(--brand-primary,#2d5a4c)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer",
        state === "selected-start" &&
          "rounded-l-[8px] bg-[var(--brand-primary,#2d5a4c)] font-semibold text-[var(--text-on-dark,#f7fafc)] cursor-pointer",
        state === "selected-middle" &&
          "bg-[var(--brand-accent-light,#fdf6ed)] font-medium text-[var(--brand-primary,#2d5a4c)] cursor-pointer",
        state === "selected-end" &&
          "rounded-r-[8px] bg-[var(--brand-primary,#2d5a4c)] font-semibold text-[var(--text-on-dark,#f7fafc)] cursor-pointer",
        state === "selected-single" &&
          "rounded-[8px] bg-[var(--brand-primary,#2d5a4c)] font-semibold text-[var(--text-on-dark,#f7fafc)] cursor-pointer",
        state === "outside" &&
          "rounded-[8px] font-normal text-[var(--text-muted,#718096)] opacity-50 hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer",
        isDisabled &&
          "rounded-[8px] font-normal text-[var(--text-muted,#718096)] opacity-45 cursor-not-allowed",
        isToday &&
          state !== "today" &&
          state !== "selected-single" &&
          state !== "selected-start" &&
          state !== "selected-end" &&
          "border border-[var(--brand-primary,#2d5a4c)]",
        className,
      )}
      {...props}
    >
      {day}
    </button>
  );
}

export interface DatePresetProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  selected?: boolean;
}

/** Кнопка быстрого выбора пресета даты или периода. */
export function DatePreset({
  label,
  selected = false,
  disabled = false,
  className,
  ...props
}: DatePresetProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center rounded-[6px] border px-[12px] py-[6px] text-[12px] leading-normal whitespace-nowrap transition-colors select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)]",
        selected
          ? "border-[var(--brand-primary,#2d5a4c)] bg-[var(--brand-accent-light,#fdf6ed)] font-semibold text-[var(--brand-primary,#2d5a4c)]"
          : "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] font-medium text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)]",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
      {...props}
    >
      {label}
    </button>
  );
}

/**
 * Формирует массив из 42 дат (6 недель, начиная с понедельника) для отображения месяца в календаре.
 *
 * @param year Год (четырёхзначный).
 * @param month Индекс месяца (0–11).
 */
export function getMonthGridDates(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);
  // Monday = 0, ..., Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const startDate = new Date(year, month, 1 - startOffset);
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(
      new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        startDate.getDate() + i,
      ),
    );
  }
  return days;
}

/**
 * Проверяет, относятся ли две даты к одному и тому же календарному дню.
 *
 * @param a Первая дата.
 * @param b Вторая дата.
 */
export function isSameCalendarDay(a?: Date | null, b?: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export interface CalendarDatePickerProps {
  value?: Date | null;
  onChange?: (date: Date) => void;
  onClose?: () => void;
  initialMonth?: Date;
  minDate?: Date;
  maxDate?: Date;
  className?: string;
}

/** Всплывающий календарь для выбора одиночной даты с переключением месяца и года. */
export function CalendarDatePicker({
  value,
  onChange,
  onClose,
  initialMonth,
  minDate,
  maxDate,
  className,
}: CalendarDatePickerProps) {
  const today = React.useMemo(() => new Date(), []);
  const [viewDate, setViewDate] = React.useState<Date>(
    () => value ?? initialMonth ?? today,
  );
  const [mode, setMode] = React.useState<"day" | "monthYear">("day");

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const days = React.useMemo(() => getMonthGridDates(year, month), [year, month]);

  const handlePrevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  const activeYearRef = React.useRef<HTMLButtonElement | null>(null);

  const years = React.useMemo(() => {
    const minYear = 1900;
    const maxYear = today.getFullYear() + 10;
    return Array.from({ length: maxYear - minYear + 1 }, (_, idx) => minYear + idx);
  }, [today]);

  React.useEffect(() => {
    if (mode === "monthYear") {
      activeYearRef.current?.scrollIntoView({ block: "center" });
    }
  }, [mode]);

  return (
    <div
      className={cn(
        "w-[304px] rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-4 shadow-[0px_10px_25px_rgba(26,32,44,0.08)]",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMode((prev) => (prev === "day" ? "monthYear" : "day"))}
          className="inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[14px] font-semibold text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer"
        >
          <span>
            {RUSSIAN_MONTHS[month]} {year}
          </span>
          <ChevronDown
            className={cn(
              "size-4 text-[var(--text-secondary,#4a5568)] transition-transform",
              mode === "monthYear" && "rotate-180",
            )}
          />
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Предыдущий месяц"
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Следующий месяц"
            className="inline-flex size-7 items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {mode === "monthYear" ? (
        <div className="grid grid-cols-2 gap-3 py-1">
          <div className="flex max-h-[180px] flex-col gap-1 overflow-y-auto pr-1">
            {RUSSIAN_MONTHS.map((mName, mIndex) => (
              <button
                key={mName}
                type="button"
                onClick={() => {
                  setViewDate(new Date(year, mIndex, 1));
                  setMode("day");
                }}
                className={cn(
                  "rounded-[6px] px-2.5 py-1.5 text-left text-[13px] cursor-pointer transition-colors",
                  mIndex === month
                    ? "bg-[var(--brand-primary,#2d5a4c)] font-semibold text-[var(--text-on-dark,#f7fafc)]"
                    : "text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f1efea)]",
                )}
              >
                {mName}
              </button>
            ))}
          </div>
          <div className="flex max-h-[180px] flex-col gap-1 overflow-y-auto pr-1">
            {years.map((y) => (
              <button
                key={y}
                ref={y === year ? activeYearRef : undefined}
                type="button"
                onClick={() => {
                  setViewDate(new Date(y, month, 1));
                  setMode("day");
                }}
                className={cn(
                  "rounded-[6px] px-2.5 py-1.5 text-left text-[13px] cursor-pointer transition-colors",
                  y === year
                    ? "bg-[var(--brand-primary,#2d5a4c)] font-semibold text-[var(--text-on-dark,#f7fafc)]"
                    : "text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f1efea)]",
                )}
              >
                {y}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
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
          <div className="grid grid-cols-7 gap-y-0.5">
            {days.map((dateObj) => {
              const isOutside = dateObj.getMonth() !== month;
              const isSelected = isSameCalendarDay(dateObj, value);
              const isCurrentDay = isSameCalendarDay(dateObj, today);
              const isOutOfBounds =
                (minDate && dateObj < minDate) || (maxDate && dateObj > maxDate);

              let dayState: CalendarDayState = "default";
              if (isOutOfBounds) dayState = "disabled";
              else if (isSelected) dayState = "selected-single";
              else if (isOutside) dayState = "outside";
              else if (isCurrentDay) dayState = "today";

              return (
                <CalendarDay
                  key={dateObj.toISOString()}
                  day={dateObj.getDate()}
                  state={dayState}
                  isToday={isCurrentDay}
                  onClick={() => {
                    onChange?.(dateObj);
                    onClose?.();
                  }}
                />
              );
            })}
          </div>
        </>
      )}

      {onClose && (
        <div className="mt-3 flex items-center justify-end border-t border-[var(--border-subtle,#ebe8df)] pt-3">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Закрыть
          </Button>
        </div>
      )}
    </div>
  );
}
