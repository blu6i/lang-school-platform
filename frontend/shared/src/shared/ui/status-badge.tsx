import * as React from "react";
import {
  AlertCircle,
  Archive,
  Award,
  Check,
  Clock,
  LockOpen,
  PlusCircle,
  Type,
  UserPlus,
  X,
} from "lucide-react";

import { cn } from "../lib/utils";

export type StatusBadgeStatus =
  | "active"
  | "in_progress"
  | "on_hold"
  | "open_set"
  | "vacation"
  | "sick_leave"
  | "completed"
  | "archived"
  | "error"
  | "draft"
  | "new"
  | "enrolled"
  | "rejected"
  | "no_background";

interface StatusConfig {
  defaultLabel: string;
  bgClass: string;
  textClass: string;
  hoverBorderClass: string;
  baseBorderClass?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_CONFIG: Record<StatusBadgeStatus, StatusConfig> = {
  active: {
    defaultLabel: "Активный",
    bgClass: "bg-[var(--status-live-bg,#ebf5f0)]",
    textClass: "text-[var(--status-live-fg,#1e6b4d)]",
    hoverBorderClass: "hover:border-[var(--status-live-fg,#1e6b4d)]",
    icon: Check,
  },
  in_progress: {
    defaultLabel: "В работе",
    bgClass: "bg-[var(--status-warning-bg,#fdf6ed)]",
    textClass: "text-[var(--status-warning-fg,#b86b1b)]",
    hoverBorderClass: "hover:border-[var(--status-warning-fg,#b86b1b)]",
    icon: Clock,
  },
  on_hold: {
    defaultLabel: "Ожидание",
    bgClass: "bg-[var(--status-warning-bg,#fdf6ed)]",
    textClass: "text-[var(--status-warning-fg,#b86b1b)]",
    hoverBorderClass: "hover:border-[var(--status-warning-fg,#b86b1b)]",
    icon: Clock,
  },
  open_set: {
    defaultLabel: "Набор открыт",
    bgClass: "bg-[var(--status-planned-bg,#eef4fb)]",
    textClass: "text-[var(--status-planned-fg,#205ca3)]",
    hoverBorderClass: "hover:border-[var(--status-planned-fg,#205ca3)]",
    icon: LockOpen,
  },
  vacation: {
    defaultLabel: "В отпуске",
    bgClass: "bg-[var(--status-warning-bg,#fdf6ed)]",
    textClass: "text-[var(--status-warning-fg,#b86b1b)]",
    hoverBorderClass: "hover:border-[var(--status-warning-fg,#b86b1b)]",
    icon: Clock,
  },
  sick_leave: {
    defaultLabel: "На больничном",
    bgClass: "bg-[var(--status-canceled-bg,#fdf0ed)]",
    textClass: "text-[var(--status-canceled-fg,#c0392b)]",
    hoverBorderClass: "hover:border-[var(--status-canceled-fg,#c0392b)]",
    icon: AlertCircle,
  },
  completed: {
    defaultLabel: "Завершена",
    bgClass: "bg-[#eef2ff]",
    textClass: "text-[#4f46e5]",
    hoverBorderClass: "hover:border-[#4f46e5]",
    icon: Award,
  },
  archived: {
    defaultLabel: "В архиве",
    bgClass: "bg-[var(--status-completed-bg,#f3f4f6)]",
    textClass: "text-[var(--status-completed-fg,#4b5563)]",
    hoverBorderClass: "hover:border-[var(--status-completed-fg,#4b5563)]",
    icon: Archive,
  },
  error: {
    defaultLabel: "Ошибка",
    bgClass: "bg-[var(--status-canceled-bg,#fdf0ed)]",
    textClass: "text-[var(--status-canceled-fg,#c0392b)]",
    hoverBorderClass: "hover:border-[var(--status-canceled-fg,#c0392b)]",
    icon: AlertCircle,
  },
  draft: {
    defaultLabel: "Черновик",
    bgClass: "bg-[var(--surface-card-subtle,#faf9f5)]",
    textClass: "text-[var(--text-muted,#718096)]",
    baseBorderClass: "border-[var(--border-subtle,#ebe8df)]",
    hoverBorderClass: "hover:border-[var(--text-muted,#718096)]",
    icon: Type,
  },
  new: {
    defaultLabel: "Новый",
    bgClass: "bg-[var(--status-planned-bg,#eef4fb)]",
    textClass: "text-[var(--status-planned-fg,#205ca3)]",
    hoverBorderClass: "hover:border-[var(--status-planned-fg,#205ca3)]",
    icon: PlusCircle,
  },
  enrolled: {
    defaultLabel: "Зачислен",
    bgClass: "bg-[var(--status-live-bg,#ebf5f0)]",
    textClass: "text-[var(--status-live-fg,#1e6b4d)]",
    hoverBorderClass: "hover:border-[var(--status-live-fg,#1e6b4d)]",
    icon: UserPlus,
  },
  rejected: {
    defaultLabel: "Отказ",
    bgClass: "bg-[var(--status-canceled-bg,#fdf0ed)]",
    textClass: "text-[var(--status-canceled-fg,#c0392b)]",
    hoverBorderClass: "hover:border-[var(--status-canceled-fg,#c0392b)]",
    icon: X,
  },
  no_background: {
    defaultLabel: "Без фона",
    bgClass: "bg-transparent",
    textClass: "text-[var(--text-secondary,#4a5568)]",
    hoverBorderClass: "hover:border-[var(--border-subtle,#ebe8df)]",
    icon: Check,
  },
};

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: StatusBadgeStatus;
  label?: string;
  showLeadingIcon?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  interactive?: boolean;
  disabled?: boolean;
}

/** Статусный бейдж с преднастроенной палитрой, иконкой и поддержкой интерактивного режима. */
export function StatusBadge({
  status,
  label,
  showLeadingIcon = true,
  leadingIcon,
  trailingIcon,
  interactive = false,
  disabled = false,
  className,
  onClick,
  ...props
}: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;
  const isClickable = interactive || Boolean(onClick);

  return (
    <span
      role={isClickable ? "button" : undefined}
      tabIndex={isClickable && !disabled ? 0 : undefined}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      className={cn(
        "inline-flex h-[28px] items-center gap-[6px] rounded-full border border-transparent px-[10px] py-[4px] text-[12px] font-semibold leading-[16px] whitespace-nowrap transition-colors",
        disabled
          ? "bg-[var(--status-completed-bg,#f3f4f6)] text-[var(--text-muted,#718096)] opacity-75 cursor-not-allowed"
          : cn(
              config.bgClass,
              config.textClass,
              config.baseBorderClass,
              isClickable &&
                cn(
                  "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] focus-visible:ring-offset-1",
                  config.hoverBorderClass,
                ),
            ),
        className,
      )}
      {...props}
    >
      {showLeadingIcon &&
        (leadingIcon ?? <Icon className="size-[14px] shrink-0" aria-hidden="true" />)}
      <span>{label ?? config.defaultLabel}</span>
      {trailingIcon && (
        <span className="inline-flex size-[12px] shrink-0 items-center justify-center">
          {trailingIcon}
        </span>
      )}
    </span>
  );
}
