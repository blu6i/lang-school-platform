import * as React from "react";

import { cn } from "../lib/utils";

export type TooltipPlacement = "top" | "top-end" | "bottom" | "left" | "right";

export interface TooltipProps {
  content?: React.ReactNode;
  placement?: TooltipPlacement;
  children: React.ReactNode;
  className?: string;
}

const POSITION_CLASSES: Record<TooltipPlacement, string> = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  "top-end": "bottom-full right-0 mb-2",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
};

const ARROW_CLASSES: Record<TooltipPlacement, string> = {
  top: "top-full left-1/2 -translate-x-1/2 border-t-[var(--surface-sidebar,#1a202c)] border-x-transparent border-b-transparent border-t-[5px] border-x-[5px] border-b-0",
  "top-end":
    "top-full right-[2px] border-t-[var(--surface-sidebar,#1a202c)] border-x-transparent border-b-transparent border-t-[5px] border-x-[5px] border-b-0",
  bottom:
    "bottom-full left-1/2 -translate-x-1/2 border-b-[var(--surface-sidebar,#1a202c)] border-x-transparent border-t-transparent border-b-[5px] border-x-[5px] border-t-0",
  left: "left-full top-1/2 -translate-y-1/2 border-l-[var(--surface-sidebar,#1a202c)] border-y-transparent border-r-transparent border-l-[5px] border-y-[5px] border-r-0",
  right:
    "right-full top-1/2 -translate-y-1/2 border-r-[var(--surface-sidebar,#1a202c)] border-y-transparent border-l-transparent border-r-[5px] border-y-[5px] border-l-0",
};

/** Всплывающая текстовая подсказка (tooltip), отображаемая при наведении или фокусе. */
export function Tooltip({
  content,
  placement = "top",
  children,
  className,
}: TooltipProps) {
  if (!content) {
    return <>{children}</>;
  }

  return (
    <div className={cn("group relative inline-flex", className)}>
      {children}
      <div
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-50 hidden whitespace-nowrap rounded-[8px] bg-[var(--surface-sidebar,#1a202c)] px-[10px] py-[6px] text-[12px] font-medium leading-[16px] text-[var(--text-on-dark,#f7fafc)] shadow-[0px_6px_16px_0px_rgba(26,32,44,0.16)] group-hover:block group-focus-within:block",
          POSITION_CLASSES[placement],
        )}
      >
        {content}
        <span
          aria-hidden="true"
          className={cn("absolute size-0 border-solid", ARROW_CLASSES[placement])}
        />
      </div>
    </div>
  );
}
