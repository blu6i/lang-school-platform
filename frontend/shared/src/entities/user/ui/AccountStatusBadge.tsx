import type { StaffAccountStatus } from "../staffTypes";
import { cn } from "../../../shared/lib/utils";

export interface AccountStatusBadgeProps {
  status: StaffAccountStatus;
  className?: string;
}

const STATUS_CONFIG: Record<
  StaffAccountStatus,
  { label: string; container: string; dot: string }
> = {
  active: {
    label: "Активен",
    container: "bg-[#ecfdf5] text-[#047857]",
    dot: "bg-[#047857]",
  },
  pending: {
    label: "Ожидает активации",
    container: "bg-[#fef3c7] text-[#92400e]",
    dot: "bg-[#b45309]",
  },
  deactivated: {
    label: "Деактивирован",
    container: "bg-[#fef2f2] text-[#b91c1c]",
    dot: "bg-[#b91c1c]",
  },
};

/**
 * Отображает статус учётной записи сотрудника CRM с цветным индикатором.
 */
export function AccountStatusBadge({ status, className }: AccountStatusBadgeProps) {
  const cfg = STATUS_CONFIG[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[6px] rounded-full px-[10px] py-[4px] text-[12px] font-semibold leading-normal whitespace-nowrap",
        cfg.container,
        className,
      )}
    >
      <span className={cn("size-[6px] shrink-0 rounded-full", cfg.dot)} />
      {cfg.label}
    </span>
  );
}
