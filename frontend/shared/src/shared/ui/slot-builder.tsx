import * as React from "react";
import { AlertCircle } from "lucide-react";

import { cn } from "../lib/utils";

export type DayToggleState = "default" | "selected" | "disabled";

export interface DayToggleProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  selected?: boolean;
  conflict?: boolean;
  interactive?: boolean;
}

/** Кнопка-переключатель дня недели в конструкторе расписания с поддержкой состояния конфликта. */
export function DayToggle({
  label,
  selected = false,
  conflict = false,
  disabled = false,
  interactive = true,
  className,
  onClick,
  ...props
}: DayToggleProps) {
  const isClickable = interactive && !disabled;

  return (
    <button
      type="button"
      disabled={disabled}
      tabIndex={isClickable ? props.tabIndex : -1}
      aria-disabled={!isClickable || undefined}
      onClick={isClickable ? onClick : undefined}
      className={cn(
        "inline-flex size-[40px] shrink-0 items-center justify-center rounded-[8px] border text-[13px] font-semibold transition-colors",
        isClickable ? "cursor-pointer" : "cursor-default",
        disabled
          ? "border-[var(--border-subtle,#ebe8df)] bg-[var(--status-completed-bg,#f3f4f6)] text-[var(--text-muted,#718096)] opacity-60 cursor-not-allowed"
          : conflict
            ? "border-[var(--status-canceled-fg,#c0392b)] bg-[var(--status-canceled-fg,#c0392b)] text-[var(--text-on-dark,#f7fafc)]"
            : selected
              ? "border-[var(--brand-primary,#2d5a4c)] bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]"
              : cn(
                  "border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-base,white)] text-[var(--text-primary,#1a202c)]",
                  isClickable && "hover:bg-[var(--surface-hover,#f1efea)]",
                ),
        className,
      )}
      {...props}
    >
      {label}
    </button>
  );
}

export type TimeChipState = "available" | "selected" | "occupied" | "disabled";

export interface TimeChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  timeRange: string;
  state?: TimeChipState;
  selected?: boolean;
  clickable?: boolean;
}

/** Кнопка-чип временного слота с отображением доступности, выбора или занятости. */
export function TimeChip({
  timeRange,
  state = "available",
  selected = false,
  clickable,
  disabled,
  className,
  ...props
}: TimeChipProps) {
  const isClickable =
    clickable ?? (state === "available" || state === "selected");
  const isDisabled = disabled || state === "disabled" || !isClickable;

  return (
    <button
      type="button"
      disabled={isDisabled}
      className={cn(
        "inline-flex h-[38px] items-center justify-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium whitespace-nowrap transition-colors",
        state === "available" &&
          "border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-base,white)] text-[var(--text-primary,#1a202c)] hover:border-[var(--brand-primary,#2d5a4c)] cursor-pointer",
        state === "selected" &&
          "border-[var(--brand-primary,#2d5a4c)] bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)] cursor-pointer",
        state === "occupied" &&
          cn(
            selected
              ? "border-[var(--status-canceled-fg,#c0392b)] bg-[var(--status-canceled-fg,#c0392b)] text-[var(--text-on-dark,#f7fafc)]"
              : "border-[var(--border-error,#f5c6cb)] bg-[var(--status-canceled-bg,#fdf0ed)] text-[var(--status-canceled-fg,#c0392b)]",
            isClickable ? "cursor-pointer hover:opacity-90" : "cursor-not-allowed",
          ),
        state === "disabled" &&
          "border-[var(--border-subtle,#ebe8df)] bg-[var(--status-completed-bg,#f3f4f6)] text-[var(--text-muted,#718096)] opacity-60 cursor-not-allowed",
        className,
      )}
      {...props}
    >
      {state === "occupied" && <AlertCircle className="size-3.5 shrink-0" />}
      <span>{timeRange}</span>
    </button>
  );
}

export interface SlotBuilderDayRow {
  dayKey: string;
  dayLabel: string;
  daySelected?: boolean;
  dayConflict?: boolean;
  dayDisabled?: boolean;
  slots: {
    id: string;
    timeRange: string;
    state: TimeChipState;
    selected?: boolean;
    clickable?: boolean;
  }[];
}

export interface SlotBuilderProps {
  title?: string;
  rows: SlotBuilderDayRow[];
  onDayToggle?: (dayKey: string) => void;
  onSlotToggle?: (dayKey: string, slotId: string) => void;
  className?: string;
}

/** Конструктор регулярного расписания с выбором дней недели и временных слотов. */
export function SlotBuilder({
  title = "Дни недели и временные слоты",
  rows,
  onDayToggle,
  onSlotToggle,
  className,
}: SlotBuilderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#fbfaf7)] p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
          {title}
        </span>
        <div className="flex items-center gap-4 text-[12px] text-[var(--text-secondary,#4a5568)]">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border border-[var(--border-input,#d9d5ca)] bg-white" />
            Свободно
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--brand-primary,#2d5a4c)]" />
            Выбрано
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[var(--status-canceled-fg,#c0392b)]" />
            Занято
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 overflow-x-auto">
        {rows.map((row) => (
          <div key={row.dayKey} className="flex w-full items-center gap-2">
            <DayToggle
              label={row.dayLabel}
              selected={row.daySelected}
              conflict={row.dayConflict}
              disabled={row.dayDisabled}
              interactive={Boolean(onDayToggle)}
              onClick={onDayToggle ? () => onDayToggle(row.dayKey) : undefined}
            />
            <div
              className="grid flex-1 gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.max(row.slots.length, 1)}, minmax(96px, 1fr))`,
              }}
            >
              {row.slots.map((slot) => (
                <TimeChip
                  key={slot.id}
                  timeRange={slot.timeRange}
                  state={slot.state}
                  selected={slot.selected}
                  clickable={slot.clickable}
                  className="w-full px-2"
                  onClick={() => onSlotToggle?.(row.dayKey, slot.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
