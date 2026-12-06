import * as React from "react";

import { cn } from "../lib/utils";

export type ScheduleSlotStatus = "free" | "booked" | "selected";

export interface ScheduleSlotCellProps {
  status: ScheduleSlotStatus;
  span?: 1 | 2;
  groupCode?: string;
  timeRange?: string;
  teacherName?: string;
  onClick?: () => void;
  className?: string;
}

/** Ячейка временного слота в дневном расписании аудиторий. */
export function ScheduleSlotCell({
  status,
  span = 1,
  groupCode,
  timeRange,
  teacherName,
  onClick,
  className,
}: ScheduleSlotCellProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-[68px] w-full flex-col justify-between rounded-[8px] border p-2.5 text-left transition-all cursor-pointer",
        span === 2 && "col-span-2",
        status === "free" &&
          "border-dashed border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-subtle,#faf9f5)] items-center justify-center text-[12px] text-[var(--text-muted,#718096)] hover:border-[var(--brand-primary,#2d5a4c)]",
        status === "booked" &&
          "border-[var(--brand-primary,#2d5a4c)] bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]",
        status === "selected" &&
          "border-2 border-[var(--brand-primary,#2d5a4c)] bg-[var(--status-live-bg,#ebf5f0)] text-[var(--text-primary,#1a202c)]",
        className,
      )}
    >
      {status === "free" ? (
        <span>Свободно</span>
      ) : (
        <>
          <div className="flex w-full items-center justify-between gap-1 text-[11px] font-semibold">
            <span className="truncate">{groupCode}</span>
            {timeRange && <span className="shrink-0 opacity-85">{timeRange}</span>}
          </div>
          {teacherName && (
            <span className="truncate text-[12px] opacity-90">{teacherName}</span>
          )}
        </>
      )}
    </button>
  );
}

export interface DayScheduleRow {
  roomId: string;
  roomName: string;
  roomMeta?: string;
  slots: (ScheduleSlotCellProps & { id: string })[];
}

export interface DayScheduleProps {
  dateLabel: string;
  summaryText?: string;
  timeColumns: string[];
  rows: DayScheduleRow[];
  className?: string;
}

/** Таблица дневного расписания с сеткой аудиторий по временным слотам. */
export function DaySchedule({
  dateLabel,
  summaryText,
  timeColumns,
  rows,
  className,
}: DayScheduleProps) {
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle,#ebe8df)] px-5 py-3.5">
        <span className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
          {dateLabel}
        </span>
        {summaryText && (
          <span className="rounded-full bg-[var(--surface-card-subtle,#faf9f5)] px-3 py-1 text-[12px] text-[var(--text-secondary,#4a5568)]">
            {summaryText}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <div
          className="grid min-w-[780px] gap-2 p-4"
          style={{
            gridTemplateColumns: `110px repeat(${timeColumns.length}, minmax(120px, 1fr))`,
          }}
        >
          <div className="flex items-center px-2 text-[12px] font-medium text-[var(--text-muted,#718096)]">
            Аудитория
          </div>
          {timeColumns.map((timeCol) => (
            <div
              key={timeCol}
              className="flex items-center justify-center text-[12px] font-medium text-[var(--text-muted,#718096)]"
            >
              {timeCol}
            </div>
          ))}

          {rows.map((row) => (
            <React.Fragment key={row.roomId}>
              <div className="flex flex-col justify-center px-2">
                <span className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                  {row.roomName}
                </span>
                {row.roomMeta && (
                  <span className="text-[11px] text-[var(--text-muted,#718096)]">
                    {row.roomMeta}
                  </span>
                )}
              </div>
              {row.slots.map((slot) => (
                <ScheduleSlotCell key={slot.id} {...slot} />
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
