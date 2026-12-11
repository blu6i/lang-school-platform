import type { StaffAccountStatus } from "../staffTypes";
import { cn } from "../../../shared/lib/utils";

export interface AccountStatusBadgeProps {
  status: StaffAccountStatus;
  className?: string;
}

const STATUS_CONFIG: Record<
  StaffAccountStatus,
  { label: string; container: string }
> = {
  active: {
    label: "Активен",
    container: "bg-[#ecfdf5] text-[#047857]",
  },
  pending: {
    label: "Ожидает активации",
    container: "bg-[#fef3c7] text-[#92400e]",
  },
  deactivated: {
    label: "Деактивирован",
    container: "bg-[#fef2f2] text-[#b91c1c]",
  },
};

/**
 * Отображает статус учётной записи сотрудника CRM.
 */
export function AccountStatusBadge({ status, className }: AccountStatusBadgeProps) {
  const cfg = STATUS_CONFIG[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-[10px] py-[4px] text-[12px] font-semibold leading-normal whitespace-nowrap",
        cfg.container,
        className,
      )}
    >
      {cfg.label}
    </span>
  );
}
