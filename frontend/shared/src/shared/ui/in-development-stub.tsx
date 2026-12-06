import * as React from "react";
import { Construction } from "lucide-react";

import { cn } from "../lib/utils";
import { StatusBadge } from "./status-badge";

export interface InDevelopmentStubProps {
  title?: string;
  description?: string;
  badgeLabel?: string;
  icon?: React.ReactNode;
  className?: string;
}

/** Заглушка для разделов интерфейса, находящихся в разработке. */
export function InDevelopmentStub({
  title = "Раздел в разработке",
  description = "Функциональность этого раздела находится в разработке и скоро станет доступна.",
  badgeLabel = "В разработке",
  icon,
  className,
}: InDevelopmentStubProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 rounded-[16px] border border-dashed border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-base,white)] px-6 py-14 text-center",
        className,
      )}
    >
      <div className="flex size-14 items-center justify-center rounded-full bg-[var(--status-warning-bg,#fdf6ed)] text-[var(--status-warning-fg,#b86b1b)]">
        {icon ?? <Construction className="size-7" aria-hidden="true" />}
      </div>
      <StatusBadge status="in_progress" label={badgeLabel} />
      <div className="max-w-md space-y-1.5">
        <h3 className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
          {title}
        </h3>
        <p className="text-[14px] leading-[20px] text-[var(--text-secondary,#4a5568)]">
          {description}
        </p>
      </div>
    </div>
  );
}
