import { AlertCircle, CheckCircle2, Clock } from "lucide-react";

import type { ClientLearningLessonRow } from "../types";
import { cn } from "../../../shared/lib/utils";

export interface AttendanceStatusBadgeProps {
  /** Статус посещаемости занятия учеником. */
  status: ClientLearningLessonRow["attendance_status"];
  /** Компактный вертикальный отступ для табличных строк. */
  compact?: boolean;
}

const ATTENDANCE_STATUS_CONFIG: Partial<
  Record<
    ClientLearningLessonRow["attendance_status"],
    {
      label: string;
      badgeClass: string;
      icon: "present" | "absent_excused" | "absent_unexcused";
    }
  >
> = {
  present: {
    label: "Присутствовал",
    badgeClass: "bg-[#ebf5f0] text-[#1e6b4d]",
    icon: "present",
  },
  absent_excused: {
    label: "Уваж. пропуск",
    badgeClass: "bg-[#fffaf0] text-[#b7791f]",
    icon: "absent_excused",
  },
  absent_unexcused: {
    label: "Отсутствовал",
    badgeClass: "bg-[#fdf2f2] text-[#c0392b]",
    icon: "absent_unexcused",
  },
};

const DEFAULT_ATTENDANCE_CONFIG = {
  label: "Отсутствовал",
  badgeClass: "bg-[#fdf2f2] text-[#c0392b]",
  icon: "absent_unexcused" as const,
};

/**
 * Отображает визуальный бейдж статуса посещаемости занятия учеником.
 * @param props Свойства компонента бейджа посещаемости.
 */
export function AttendanceStatusBadge({
  status,
  compact = false,
}: AttendanceStatusBadgeProps) {
  const config = ATTENDANCE_STATUS_CONFIG[status] ?? DEFAULT_ATTENDANCE_CONFIG;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 text-[12px] font-medium",
        compact ? "py-0.5" : "py-1",
        config.badgeClass,
      )}
    >
      {config.icon === "present" && <CheckCircle2 className="size-3.5" />}
      {config.icon === "absent_excused" && <Clock className="size-3.5" />}
      {config.icon === "absent_unexcused" && (
        <AlertCircle className="size-3.5" />
      )}
      <span>{config.label}</span>
    </span>
  );
}
