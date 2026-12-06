import * as React from "react";

import { cn } from "../lib/utils";

export interface PropertyItemProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  children: React.ReactNode;
}

/** Компактная карточка пары «название свойства — значение» в единой рамке. */
export function PropertyItem({
  label,
  children,
  className,
  ...props
}: PropertyItemProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-[12px] rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-[12px] py-[10px]",
        className,
      )}
      {...props}
    >
      <span className="text-[13px] font-normal text-[var(--text-secondary,#4a5568)] whitespace-nowrap">
        {label}
      </span>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
