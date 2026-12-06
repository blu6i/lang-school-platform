import * as React from "react";

import {
  CurrentWeekButton,
  DateRangePicker,
  type DateRangeValue,
} from "./date-range-picker";

export type AvailabilityCellKind =
  | "available"
  | "free"
  | "occupied"
  | "repair"
  | "vacation"
  | "sick_leave"
  | "unavailable";

export interface AvailabilityMatrixCell {
  date: string;
  status: AvailabilityCellKind;
  title?: string;
  subtitle?: string;
  description?: string;
}

export interface AvailabilityMatrixRow {
  slot_id: number;
  lesson_number: number;
  start_time: string;
  end_time: string;
  cells: AvailabilityMatrixCell[];
}

export interface AvailabilityLegendItem {
  label: string;
  swatchClassName: string;
}

export interface AvailabilityMatrixProps {
  dates: string[];
  rows: AvailabilityMatrixRow[];
  legendItems: AvailabilityLegendItem[];
  dateRange: DateRangeValue;
  onDateRangeChange: (range: DateRangeValue) => void;
  onSelectCurrentWeek?: (range: DateRangeValue) => void;
  showCurrentWeekButton?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  isDateRangeValid?: boolean;
  errorText?: string;
  emptyText?: string;
}

/**
 * Форматирует ISO-дату в короткий заголовок столбца на русском языке.
 *
 * @param isoDate Дата в формате YYYY-MM-DD.
 */
function formatDayHeaderRu(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/**
 * Отрисовывает содержимое ячейки матрицы доступности в зависимости от её статуса.
 *
 * @param cell Данные ячейки матрицы доступности.
 */
function renderCellContent(cell: AvailabilityMatrixCell) {
  if (cell.status === "occupied") {
    return (
      <div
        title={cell.description || cell.title}
        className="flex h-[72px] flex-col items-center justify-center rounded-[8px] bg-[#2d5a4c] px-2 text-center text-white transition-colors"
      >
        <span className="truncate text-[13px] font-semibold">
          {cell.title || "Занятие"}
        </span>
        {cell.subtitle && (
          <span className="truncate text-[11px] text-white/85">
            {cell.subtitle}
          </span>
        )}
      </div>
    );
  }

  if (cell.status === "available" || cell.status === "free") {
    return (
      <div
        title={cell.description || "Свободно"}
        className="flex h-[72px] items-center justify-center rounded-[8px] border border-dashed border-[#63b88c]/70 bg-[#eaf7f0]/50 px-2 text-center text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors hover:border-solid hover:border-[#2d5a4c]"
      >
        Свободно
      </div>
    );
  }

  const label =
    cell.title ??
    (cell.status === "repair"
      ? "Ремонт / ТО"
      : cell.status === "vacation"
        ? "Отпуск"
        : cell.status === "sick_leave"
          ? "Больничный"
          : "Недоступно");

  return (
    <div
      title={cell.description || label}
      className="flex h-[72px] flex-col items-center justify-center rounded-[8px] border border-[#d1cdc3] bg-[#efece6] px-2 text-center text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors hover:border-[#2d5a4c]"
    >
      <span>{label}</span>
    </div>
  );
}

/** Матрица доступности по слотам расписания и датам с выбором периода и легендой. */
export function AvailabilityMatrix({
  dates,
  rows,
  legendItems,
  dateRange,
  onDateRangeChange,
  onSelectCurrentWeek,
  showCurrentWeekButton = true,
  isLoading = false,
  isError = false,
  isDateRangeValid = true,
  errorText = "Не удалось загрузить матрицу доступности (проверьте диапазон дат, максимум 31 день).",
  emptyText = "В справочнике «Расписание звонков» пока не настроены слоты уроков.",
}: AvailabilityMatrixProps) {
  const [hoveredCell, setHoveredCell] = React.useState<{
    slotId: number;
    date: string;
  } | null>(null);

  return (
    <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white p-5 shadow-[0px_1px_1.5px_rgba(26,32,44,0.02)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--text-secondary,#4a5568)]">
          {legendItems.map((item) => (
            <div key={item.label} className="flex items-center gap-2">
              <span className={item.swatchClassName} />
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DateRangePicker
            label="Период:"
            showClear={false}
            value={dateRange}
            onChange={onDateRangeChange}
          />
          {showCurrentWeekButton && onSelectCurrentWeek && (
            <CurrentWeekButton onSelectRange={onSelectCurrentWeek} />
          )}
        </div>
      </div>

      {!isDateRangeValid ? (
        <p className="rounded-[10px] border border-[var(--status-canceled-fg,#c0392b)]/30 bg-[var(--status-canceled-bg,#fdf2f2)] px-4 py-3 text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
          Дата начала диапазона не может быть позже даты окончания.
        </p>
      ) : isLoading ? (
        <p className="py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
          Загрузка матрицы доступности...
        </p>
      ) : isError ? (
        <p className="py-6 text-center text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
          {errorText}
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
          {emptyText}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[12px] border border-[var(--border-subtle,#ebe8df)]">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)]">
                <th className="w-[120px] border-r border-[var(--border-subtle,#ebe8df)] px-3 py-2.5 text-center text-[12px] font-medium text-[var(--text-muted,#718096)]">
                  Время
                </th>
                {dates.map((iso) => {
                  const isHoveredCol = hoveredCell?.date === iso;
                  return (
                    <th
                      key={iso}
                      className={
                        isHoveredCol
                          ? "border-b-2 border-r border-[var(--border-subtle,#ebe8df)] border-b-[#2d5a4c] bg-[#eaf7f0] px-2 py-2.5 text-center text-[12px] font-semibold text-[#1e6b47] transition-colors last:border-r-0"
                          : "border-r border-[var(--border-subtle,#ebe8df)] px-2 py-2.5 text-center text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors last:border-r-0"
                      }
                    >
                      {formatDayHeaderRu(iso)}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody onMouseLeave={() => setHoveredCell(null)}>
              {rows.map((row) => {
                const isHoveredRow = hoveredCell?.slotId === row.slot_id;
                return (
                  <tr
                    key={row.slot_id}
                    className="border-b border-[var(--border-subtle,#ebe8df)] last:border-b-0"
                  >
                    <td
                      className={
                        isHoveredRow
                          ? "border-r-2 border-r-[#2d5a4c] bg-[#eaf7f0] px-2 py-3 text-center transition-colors"
                          : "border-r border-[var(--border-subtle,#ebe8df)] bg-[#fdfcfb] px-2 py-3 text-center transition-colors"
                      }
                    >
                      <div
                        className={
                          isHoveredRow
                            ? "text-[12px] font-semibold text-[#1e6b47]"
                            : "text-[12px] font-medium text-[var(--text-secondary,#4a5568)]"
                        }
                      >
                        {row.start_time} – {row.end_time}
                      </div>
                      <div
                        className={
                          isHoveredRow
                            ? "text-[11px] font-medium text-[#1e6b47]"
                            : "text-[11px] text-[var(--text-muted,#718096)]"
                        }
                      >
                        Урок {row.lesson_number}
                      </div>
                    </td>
                    {row.cells.map((cell) => (
                      <td
                        key={cell.date}
                        onMouseEnter={() =>
                          setHoveredCell({
                            slotId: row.slot_id,
                            date: cell.date,
                          })
                        }
                        className="border-r border-[var(--border-subtle,#ebe8df)] p-1.5 last:border-r-0"
                      >
                        {renderCellContent(cell)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
