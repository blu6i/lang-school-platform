import type { EmployeeRole } from "../types";
import { USER_ROLE_LABELS } from "../lib/labels";
import { cn } from "../../../shared/lib/utils";

export interface RoleBadgeProps {
  role: EmployeeRole;
  className?: string;
}

const ROLE_STYLES: Record<EmployeeRole, string> = {
  admin: "bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]",
  manager: "bg-[#eff6ff] border-[#bfdbfe] text-[#1d4ed8]",
  methodist: "bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]",
  teacher: "bg-[#fffbeb] border-[#fde68a] text-[#b45309]",
};

/**
 * Отображает цветной бейдж роли сотрудника CRM в соответствии с дизайн-системой.
 */
export function RoleBadge({ role, className }: RoleBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-[10px] py-[4px] text-[12px] font-semibold leading-normal whitespace-nowrap",
        ROLE_STYLES[role],
        className,
      )}
    >
      {USER_ROLE_LABELS[role]}
    </span>
  );
}
