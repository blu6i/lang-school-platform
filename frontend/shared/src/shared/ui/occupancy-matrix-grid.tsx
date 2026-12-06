import * as React from "react";

import type { ScheduleOverviewLesson } from "../../entities/group/types";
import { cn } from "../lib/utils";

export interface OccupancyGridRow {
  id: number;
  title: string;
  badge?: string;
}

export interface OccupancyBellSlot {
  id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
}

export interface OccupancyMatrixGridProps {
  rowHeaderLabel: string;
  rows: OccupancyGridRow[];
  bellSlots: OccupancyBellSlot[];
  lessons: ScheduleOverviewLesson[];
  /** По какому полю урока привязывать его к строке (`classroom_id` или `teacher_id`). */
  matchBy: "classroom" | "teacher";
  /** Что показывать в нижней строке занятой ячейки (преподавателя или аудиторию). */
  cellSecondaryField: "teacher" | "classroom";
  emptyMessage?: string;
  onLessonClick: (lesson: ScheduleOverviewLesson) => void;
}

/**
 * Возвращает CSS-классы оформления ячейки урока в зависимости от его статуса и признака переноса.
 *
 * @param lesson Данные урока для отображения в ячейке матрицы занятости.
 */
function getCellStyleClasses(lesson: ScheduleOverviewLesson): string {
  if (lesson.effective_status === "in_progress") {
    return "border-[#1f4e43] bg-[#1f4e43] text-white";
  }
  if (lesson.effective_status === "canceled") {
    return "border-[#e07a7a] bg-[#fdf2f2] text-[#c0392b]";
  }
  if (lesson.is_rescheduled) {
    return "border-[#d97706] bg-[#fffaf0] text-[#b45309]";
  }
  if (lesson.effective_status === "completed") {
    return "border-[#d9d5ca] bg-[#f5f3ed] text-[#4a5568]";
  }
  return "border-[#2d5a4c] bg-[#f4faf7] text-[#1f4e43]";
}

/** Общая грид-сетка занятости аудиторий и преподавателей согласно макету 421:7440. */
export function OccupancyMatrixGrid({
  rowHeaderLabel,
  rows,
  bellSlots,
  lessons,
  matchBy,
  cellSecondaryField,
  emptyMessage = "Нет записей по заданным фильтрам.",
  onLessonClick,
}: OccupancyMatrixGridProps) {
  const [hoveredCell, setHoveredCell] = React.useState<{
    rowId: number;
    slotId: number;
  } | null>(null);

  const lessonsByCell = React.useMemo(() => {
    const map = new Map<string, ScheduleOverviewLesson[]>();
    for (const lesson of lessons) {
      const rowId =
        matchBy === "classroom" ? lesson.classroom_id : lesson.teacher_id;
      const slotId = lesson.bell_slot_id;
      if (!rowId || !slotId) continue;
      const key = `${rowId}:${slotId}`;
      const list = map.get(key) ?? [];
      list.push(lesson);
      map.set(key, list);
    }
    return map;
  }, [lessons, matchBy]);

  if (rows.length === 0) {
    return (
      <div className="rounded-[12px] border border-dashed border-[#d9d5ca] bg-white p-8 text-center text-[14px] text-[#718096]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Легенда статусов */}
      <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#4a5568]">
        <span className="text-[#718096]">Статус урока:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] border border-[#2d5a4c] bg-[#f4faf7]" />
          Запланирован
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] bg-[#1f4e43]" />
          Идёт
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] border border-[#d9d5ca] bg-[#f5f3ed]" />
          Проведён
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] border border-[#e07a7a] bg-[#fdf2f2]" />
          Отменён
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] border border-[#d97706] bg-[#fffaf0]" />
          Перенесён
        </span>
      </div>

      {/* Прокручиваемая матрица */}
      <div className="overflow-x-auto rounded-[12px] border border-[#ebe8df] bg-white">
        <table className="w-full border-separate border-spacing-0 text-left">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-[200px] border-b border-[#ebe8df] bg-[#faf9f5] px-4 py-3 text-[12px] font-semibold text-[#718096] shadow-[1px_0_0_0_#ebe8df]">
                {rowHeaderLabel}
              </th>
              {bellSlots.map((slot) => {
                const isSlotHovered = hoveredCell?.slotId === slot.id;
                return (
                  <th
                    key={slot.id}
                    className={cn(
                      "min-w-[148px] border-b border-[#ebe8df] px-2.5 py-3 text-center text-[12px] font-semibold transition-colors",
                      isSlotHovered
                        ? "bg-[#ebf5f0] text-[#2d5a4c] shadow-[inset_0_-2px_0_0_#2d5a4c]"
                        : "bg-[#faf9f5] text-[#718096]",
                    )}
                  >
                    {slot.start_time} - {slot.end_time}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody onMouseLeave={() => setHoveredCell(null)}>
            {rows.map((row, rowIdx) => {
              const rowBorderClass =
                rowIdx < rows.length - 1 ? "border-b border-[#ebe8df]" : "";
              const isRowHovered = hoveredCell?.rowId === row.id;
              return (
              <tr
                key={row.id}
                className={cn(
                  "transition-colors",
                  isRowHovered ? "bg-[#faf9f5]/70" : "hover:bg-[#faf9f5]/40",
                )}
              >
                <td
                  className={cn(
                    "sticky left-0 z-10 px-4 py-3 transition-colors",
                    isRowHovered
                      ? "bg-[#ebf5f0] shadow-[1px_0_0_0_#2d5a4c,inset_-1px_0_0_0_#2d5a4c]"
                      : "bg-white shadow-[1px_0_0_0_#ebe8df]",
                    rowBorderClass,
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-[14px] font-semibold transition-colors",
                        isRowHovered ? "text-[#2d5a4c]" : "text-[#1a202c]",
                      )}
                    >
                      {row.title}
                    </span>
                    {row.badge && (
                      <span className="shrink-0 rounded-[6px] border border-[#ebe8df] bg-[#faf9f5] px-2 py-0.5 text-[11px] font-medium text-[#718096]">
                        {row.badge}
                      </span>
                    )}
                  </div>
                </td>
                {bellSlots.map((slot) => {
                  const cellLessons =
                    lessonsByCell.get(`${row.id}:${slot.id}`) ?? [];
                  const primary = cellLessons[0];
                  const isColHovered = hoveredCell?.slotId === slot.id;
                  if (!primary) {
                    return (
                      <td
                        key={slot.id}
                        onMouseEnter={() =>
                          setHoveredCell({ rowId: row.id, slotId: slot.id })
                        }
                        className={cn(
                          "p-2 transition-colors",
                          isColHovered && !isRowHovered && "bg-[#ebf5f0]/30",
                          rowBorderClass,
                        )}
                      >
                        <div
                          className={cn(
                            "flex h-[68px] items-center justify-center rounded-[8px] border bg-[#faf9f5] text-[12px] font-medium text-[#9ca3af] transition-colors",
                            isRowHovered && isColHovered
                              ? "border-[#2d5a4c]"
                              : "border-[#ebe8df]",
                          )}
                        >
                          Свободно
                        </div>
                      </td>
                    );
                  }
                  const isInProgress =
                    primary.effective_status === "in_progress";
                  const secondaryText =
                    cellSecondaryField === "teacher"
                      ? primary.teacher_name || "—"
                      : primary.classroom_name || "—";
                  const capacityLabel = primary.classroom_capacity
                    ? `${primary.enrolled_count}/${primary.classroom_capacity}`
                    : String(primary.enrolled_count);

                  return (
                    <td
                      key={slot.id}
                      onMouseEnter={() =>
                        setHoveredCell({ rowId: row.id, slotId: slot.id })
                      }
                      className={cn(
                        "p-2 transition-colors",
                        isColHovered && !isRowHovered && "bg-[#ebf5f0]/30",
                        rowBorderClass,
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onLessonClick(primary)}
                        className={cn(
                          "flex h-[68px] w-full cursor-pointer flex-col justify-between rounded-[8px] border p-2.5 text-left transition-all hover:brightness-[0.97]",
                          getCellStyleClasses(primary),
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-[12px] font-bold">
                            {primary.group_code || primary.group_name}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold",
                              isInProgress
                                ? "bg-white/20 text-white"
                                : "border border-current/20 bg-white/80",
                            )}
                          >
                            {capacityLabel}
                          </span>
                        </div>
                        <span className="truncate text-[11px] font-medium opacity-90">
                          {secondaryText}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
