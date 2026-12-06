import * as React from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import type { ScheduleCalendarDay } from "../../entities/group/types";
import { cn } from "../lib/utils";

const WEEKDAY_HEADERS = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
];

const MONTH_NAMES_NOMINATIVE = [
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
];

/**
 * Форматирует подпись количества уроков для ячейки теплового календаря с учётом выходного дня.
 *
 * @param count Количество уроков за день.
 * @param isSunday Признак воскресенья (для отображения подписи «Выходной» при нуле уроков).
 */
function formatLessonsLabel(count: number, isSunday: boolean): string {
  if (count <= 0) return isSunday ? "Выходной" : "Нет уроков";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} урок`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} урока`;
  }
  return `${count} уроков`;
}

/**
 * Вычисляет уровень интенсивности тепловой карты (0–4) по отношению числа уроков к максимуму за месяц.
 *
 * @param count Количество уроков в выбранный день.
 * @param maxCount Максимальное количество уроков за день в текущем месяце.
 */
function getHeatLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (maxCount <= 1) return 4;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.78) return 3;
  return 4;
}

const HEAT_CELL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-[#faf9f5] border-[#ebe8df] text-[#1a202c]",
  1: "bg-[#ebf5f0] border-[#d3e8dc] text-[#1a202c]",
  2: "bg-[#cde5d9] border-[#b2d6c4] text-[#1a202c]",
  3: "bg-[#79ae99] border-[#669b86] text-[#1a202c]",
  4: "bg-[#2d5a4c] border-[#24483d] text-white",
};

const HEAT_SUBTEXT_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "text-[#9ca3af]",
  1: "text-[#2d5a4c]",
  2: "text-[#1e5a46]",
  3: "text-[#174436]",
  4: "text-[#e2f1ea]",
};

export interface ScheduleHeatmapCalendarProps {
  /** Текущий месяц в формате `YYYY-MM`. */
  month: string;
  /** Выбранная дата в формате `YYYY-MM-DD`. */
  selectedDate: string;
  /** Дни месяца с количеством уроков. */
  days: ScheduleCalendarDay[];
  /** Максимальное число уроков в месяце для масштаба тепловой карты. */
  maxLessonsCount: number;
  isLoading?: boolean;
  onMonthChange: (nextMonth: string) => void;
  onSelectDate: (isoDate: string) => void;
}

/**
 * Сдвигает строку месяца формата YYYY-MM на заданное число месяцев.
 *
 * @param monthIso Исходный месяц в формате YYYY-MM.
 * @param delta Сдвиг в месяцах (может быть положительным или отрицательным).
 */
function shiftMonth(monthIso: string, delta: number): string {
  const [y, m] = monthIso.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Возвращает сегодняшнюю локальную дату в формате YYYY-MM-DD. */
function getTodayIsoLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Общий тепловой календарь занятости по дням месяца согласно макету 414:11001. */
export function ScheduleHeatmapCalendar({
  month,
  selectedDate,
  days,
  maxLessonsCount,
  isLoading = false,
  onMonthChange,
  onSelectDate,
}: ScheduleHeatmapCalendarProps) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const pickerRef = React.useRef<HTMLDivElement>(null);

  const [yearNum, monthNum] = React.useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return [y || new Date().getFullYear(), m || new Date().getMonth() + 1];
  }, [month]);

  const [pickerYear, setPickerYear] = React.useState(yearNum);
  React.useEffect(() => {
    setPickerYear(yearNum);
  }, [yearNum]);

  React.useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [pickerOpen]);

  const todayIso = React.useMemo(() => getTodayIsoLocal(), []);
  const monthLabel = `${MONTH_NAMES_NOMINATIVE[monthNum - 1]} ${yearNum}`;

  const gridCells = React.useMemo(() => {
    const countsMap = new Map<string, number>();
    for (const d of days) {
      countsMap.set(d.date, d.lessons_count);
    }

    const firstDay = new Date(yearNum, monthNum - 1, 1);
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
    // Понедельник = 0 .. Воскресенье = 6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: {
      iso: string;
      dayNum: number;
      inCurrentMonth: boolean;
      isSunday: boolean;
      lessonsCount: number;
    }[] = [];

    for (let i = startOffset - 1; i >= 0; i -= 1) {
      const d = new Date(yearNum, monthNum - 1, -i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      cells.push({
        iso,
        dayNum: d.getDate(),
        inCurrentMonth: false,
        isSunday: d.getDay() === 0,
        lessonsCount: 0,
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(yearNum, monthNum - 1, day);
      const iso = `${yearNum}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({
        iso,
        dayNum: day,
        inCurrentMonth: true,
        isSunday: d.getDay() === 0,
        lessonsCount: countsMap.get(iso) ?? 0,
      });
    }

    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - startOffset - daysInMonth + 1;
      const d = new Date(yearNum, monthNum, nextIdx);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      cells.push({
        iso,
        dayNum: d.getDate(),
        inCurrentMonth: false,
        isSunday: d.getDay() === 0,
        lessonsCount: 0,
      });
    }

    return cells;
  }, [days, yearNum, monthNum]);

  return (
    <div className="space-y-4 rounded-[12px] border border-[#ebe8df] bg-white p-5">
      {/* Управление месяцем */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => onMonthChange(shiftMonth(month, -1))}
          className="inline-flex h-[36px] cursor-pointer items-center gap-1 rounded-[8px] border border-[#d9d5ca] bg-white px-3 text-[13px] font-medium text-[#1a202c] hover:bg-[#faf9f5]"
        >
          <ChevronLeft className="size-4 text-[#4a5568]" />
          <span>Предыдущий</span>
        </button>

        <div className="relative" ref={pickerRef}>
          <button
            type="button"
            onClick={() => setPickerOpen((prev) => !prev)}
            className="inline-flex h-[36px] cursor-pointer items-center gap-2 rounded-[8px] border border-[#d9d5ca] bg-white px-3.5 text-[13px] font-medium text-[#1a202c] hover:bg-[#faf9f5]"
          >
            <Calendar className="size-4 text-[#4a5568]" />
            <span>{monthLabel}</span>
            <ChevronDown
              className={cn(
                "size-4 text-[#4a5568] transition-transform",
                pickerOpen && "rotate-180",
              )}
            />
          </button>

          {pickerOpen && (
            <div className="absolute left-0 top-full z-40 mt-2 w-[260px] rounded-[12px] border border-[#ebe8df] bg-white p-3 shadow-[0px_10px_20px_rgba(26,32,44,0.12)]">
              <div className="mb-2.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[6px] hover:bg-[#f1efea]"
                  aria-label="Предыдущий год"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-[13px] font-semibold text-[#1a202c]">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y + 1)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[6px] hover:bg-[#f1efea]"
                  aria-label="Следующий год"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {MONTH_NAMES_NOMINATIVE.map((name, idx) => {
                  const target = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
                  const active = target === month;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        onMonthChange(target);
                        setPickerOpen(false);
                      }}
                      className={cn(
                        "cursor-pointer rounded-[6px] px-2 py-1.5 text-[12px] font-medium transition-colors",
                        active
                          ? "bg-[#2d5a4c] text-white"
                          : "bg-[#faf9f5] text-[#1a202c] hover:bg-[#ebf5f0]",
                      )}
                    >
                      {name.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
          className="inline-flex h-[36px] cursor-pointer items-center gap-1 rounded-[8px] border border-[#d9d5ca] bg-white px-3 text-[13px] font-medium text-[#1a202c] hover:bg-[#faf9f5]"
        >
          <span>Следующий</span>
          <ChevronRight className="size-4 text-[#4a5568]" />
        </button>

        {isLoading && (
          <span className="ml-auto text-[12px] text-[#718096]">
            Обновление...
          </span>
        )}
      </div>

      {/* Сетка календаря */}
      <div className="overflow-x-auto">
        <div className="min-w-[680px] space-y-2">
          <div className="grid grid-cols-7 gap-2">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="flex h-[30px] items-center justify-center rounded-[6px] bg-[#faf9f5] text-[12px] font-medium text-[#718096]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {gridCells.map((cell) => {
              if (!cell.inCurrentMonth) {
                return (
                  <div
                    key={cell.iso}
                    className="flex min-h-[72px] flex-col justify-between rounded-[10px] border border-[#f1efea] bg-white p-2.5 opacity-60"
                  >
                    <span className="text-[13px] font-medium text-[#a0aec0]">
                      {String(cell.dayNum).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] text-[#a0aec0]">
                      Нет уроков
                    </span>
                  </div>
                );
              }

              const level = getHeatLevel(cell.lessonsCount, maxLessonsCount);
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => onSelectDate(cell.iso)}
                  className={cn(
                    "flex min-h-[72px] cursor-pointer flex-col justify-between rounded-[10px] border p-2.5 text-left transition-all",
                    HEAT_CELL_CLASSES[level],
                    isSelected
                      ? level === 4
                        ? "border-[#143027] shadow-[inset_0_0_0_2px_rgba(255,255,255,0.9)]"
                        : "border-[#2d5a4c] shadow-[inset_0_0_0_1px_#2d5a4c]"
                      : "hover:brightness-[0.98]",
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[13px] font-semibold">
                      {String(cell.dayNum).padStart(2, "0")}
                    </span>
                    {isToday && (
                      <span className="rounded-[6px] bg-[#fef3c7] px-1.5 py-0.5 text-[10px] font-semibold text-[#b45309]">
                        Сегодня
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "text-[11px] font-medium",
                      HEAT_SUBTEXT_CLASSES[level],
                    )}
                  >
                    {formatLessonsLabel(cell.lessonsCount, cell.isSunday)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Легенда тепловой карты */}
      <div className="flex items-center justify-end gap-2 pt-1 text-[12px] text-[#718096]">
        <span>Минимум</span>
        <span className="size-3.5 rounded-[3px] border border-[#ebe8df] bg-[#faf9f5]" />
        <span className="size-3.5 rounded-[3px] border border-[#d3e8dc] bg-[#ebf5f0]" />
        <span className="size-3.5 rounded-[3px] border border-[#b2d6c4] bg-[#cde5d9]" />
        <span className="size-3.5 rounded-[3px] border border-[#669b86] bg-[#79ae99]" />
        <span className="size-3.5 rounded-[3px] border border-[#24483d] bg-[#2d5a4c]" />
        <span>Максимум</span>
      </div>
    </div>
  );
}
