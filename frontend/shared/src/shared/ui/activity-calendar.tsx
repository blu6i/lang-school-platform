import * as React from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { RUSSIAN_WEEKDAYS_SHORT } from "./calendar";

export type ActivityLevel = 0 | 1 | 2 | 3 | 4 | "weekend";

export interface ActivityCalendarDay {
  date: string;
  dayNumber: number;
  lessonsCount: number;
  level: ActivityLevel;
  isToday?: boolean;
  isSelected?: boolean;
}

export interface ActivityDayCellProps {
  day: ActivityCalendarDay;
  onClick?: (day: ActivityCalendarDay) => void;
  className?: string;
}

const LEVEL_STYLES: Record<ActivityLevel, string> = {
  0: "bg-[var(--surface-card-base,white)] border-[var(--border-subtle,#ebe8df)] text-[var(--text-primary,#1a202c)]",
  1: "bg-[#eaf3ee] border-[#cfe4d8] text-[var(--text-primary,#1a202c)]",
  2: "bg-[#b7d9c6] border-[#96c6ac] text-[var(--text-primary,#1a202c)]",
  3: "bg-[#5ea483] border-[#4b9170] text-white",
  4: "bg-[var(--brand-primary,#2d5a4c)] border-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]",
  weekend:
    "bg-[var(--surface-card-subtle,#faf9f5)] border-[var(--border-subtle,#ebe8df)] text-[var(--text-muted,#718096)]",
};

/**
 * Форматирует подпись количества уроков для ячейки календаря активности.
 *
 * @param count Количество уроков за день.
 * @param level Уровень активности дня.
 */
function formatLessonsLabel(count: number, level: ActivityLevel): string {
  if (level === "weekend") return "Выходной";
  if (count === 0) return "Нет уроков";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} урок`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} урока`;
  }
  return `${count} уроков`;
}

/** Ячейка одного дня в календаре активности с цветовой индикацией нагрузки. */
export function ActivityDayCell({
  day,
  onClick,
  className,
}: ActivityDayCellProps) {
  return (
    <button
      type="button"
      onClick={() => onClick?.(day)}
      className={cn(
        "flex h-[76px] w-full flex-col justify-between rounded-[10px] border p-2.5 text-left transition-all cursor-pointer",
        LEVEL_STYLES[day.level],
        day.isSelected &&
          "ring-2 ring-[var(--brand-primary,#2d5a4c)] ring-offset-1",
        className,
      )}
    >
      <div className="flex w-full items-center justify-between gap-1">
        <span className="text-[13px] font-semibold leading-none">
          {String(day.dayNumber).padStart(2, "0")}
        </span>
        {day.isToday && (
          <span className="rounded-full bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand-primary,#2d5a4c)]">
            Сегодня
          </span>
        )}
      </div>
      <span className="text-[12px] leading-none opacity-85">
        {formatLessonsLabel(day.lessonsCount, day.level)}
      </span>
    </button>
  );
}

export interface ActivityCalendarProps {
  scale?: "month" | "week";
  onScaleChange?: (scale: "month" | "week") => void;
  periodLabel: string;
  onPrev?: () => void;
  onNext?: () => void;
  days: ActivityCalendarDay[];
  onDayClick?: (day: ActivityCalendarDay) => void;
  className?: string;
}

/** Календарь активности с переключением масштаба (неделя/месяц) и легендой нагрузки. */
export function ActivityCalendar({
  scale = "month",
  onScaleChange,
  periodLabel,
  onPrev,
  onNext,
  days,
  onDayClick,
  className,
}: ActivityCalendarProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-1">
          <button
            type="button"
            onClick={() => onScaleChange?.("week")}
            className={cn(
              "rounded-[6px] px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer",
              scale === "week"
                ? "bg-[var(--surface-card-base,white)] text-[var(--text-primary,#1a202c)] shadow-xs"
                : "text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]",
            )}
          >
            Неделя
          </button>
          <button
            type="button"
            onClick={() => onScaleChange?.("month")}
            className={cn(
              "rounded-[6px] px-3 py-1 text-[13px] font-medium transition-colors cursor-pointer",
              scale === "month"
                ? "bg-[var(--surface-card-base,white)] text-[var(--text-primary,#1a202c)] shadow-xs"
                : "text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]",
            )}
          >
            Месяц
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onPrev}>
            Предыдущий
          </Button>
          <span className="min-w-[140px] text-center text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
            {periodLabel}
          </span>
          <Button variant="secondary" size="sm" onClick={onNext}>
            Следующий
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {RUSSIAN_WEEKDAYS_SHORT.map((wd) => (
          <div
            key={wd}
            className="py-1 text-center text-[12px] font-medium text-[var(--text-muted,#718096)]"
          >
            {wd}
          </div>
        ))}
        {days.map((day) => (
          <ActivityDayCell key={day.date} day={day} onClick={onDayClick} />
        ))}
      </div>

      <div className="flex items-center justify-end gap-2 text-[11px] text-[var(--text-muted,#718096)]">
        <span>Меньше</span>
        <span className="size-3 rounded-[3px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]" />
        <span className="size-3 rounded-[3px] bg-[#eaf3ee]" />
        <span className="size-3 rounded-[3px] bg-[#b7d9c6]" />
        <span className="size-3 rounded-[3px] bg-[#5ea483]" />
        <span className="size-3 rounded-[3px] bg-[var(--brand-primary,#2d5a4c)]" />
        <span>Больше</span>
      </div>
    </div>
  );
}
