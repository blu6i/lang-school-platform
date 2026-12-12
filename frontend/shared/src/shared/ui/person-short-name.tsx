import * as React from "react";
import { createPortal } from "react-dom";

import {
  formatUserShortName,
  resolveUserFullName,
  type FullNameSource,
} from "../../entities/user/lib/formatUserName";
import { cn } from "../lib/utils";

export interface PersonShortNameProps {
  /** Готовая строка с полным ФИО (используется, если не передан объект user). */
  name?: string | null;
  /** Объект пользователя с полями ФИО и email. */
  user?: FullNameSource | null;
  /** Значение по умолчанию, если ФИО отсутствует. */
  fallback?: string;
  /** Дополнительные CSS-классы для отображаемого текста. */
  className?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

/**
 * Отображает ФИО в сокращённом формате «Фамилия И. О.» и показывает полное ФИО в тултипе при наведении.
 */
export function PersonShortName({
  name,
  user,
  fallback = "—",
  className,
}: PersonShortNameProps) {
  const source = user ?? name;
  const shortName = formatUserShortName(source, fallback);
  const fullName = resolveUserFullName(source, fallback);
  const hasDistinctFullName =
    Boolean(fullName) && fullName !== fallback && fullName !== shortName;

  const triggerRef = React.useRef<HTMLSpanElement | null>(null);
  const [coords, setCoords] = React.useState<TooltipCoords | null>(null);

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el || !hasDistinctFullName) return;
    const rect = el.getBoundingClientRect();
    const placement: "top" | "bottom" = rect.top > 48 ? "top" : "bottom";
    const left = Math.min(
      Math.max(rect.left + rect.width / 2, 24),
      window.innerWidth - 24,
    );
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left, placement });
  }, [hasDistinctFullName]);

  const hideTooltip = React.useCallback(() => {
    setCoords(null);
  }, []);

  if (!hasDistinctFullName) {
    return <span className={className}>{shortName}</span>;
  }

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={updatePosition}
        onMouseLeave={hideTooltip}
        aria-label={fullName}
        className={cn("inline-block", className)}
      >
        {shortName}
      </span>
      {coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              transform:
                coords.placement === "top"
                  ? "translate(-50%, -100%)"
                  : "translate(-50%, 0)",
            }}
            className="pointer-events-none z-[120] whitespace-nowrap rounded-[8px] bg-[var(--surface-sidebar,#1a202c)] px-[10px] py-[6px] text-[12px] font-medium leading-[16px] text-[var(--text-on-dark,#f7fafc)] shadow-[0px_6px_16px_0px_rgba(26,32,44,0.16)]"
          >
            {fullName}
            <span
              aria-hidden="true"
              className={cn(
                "absolute left-1/2 -translate-x-1/2 size-0 border-solid",
                coords.placement === "top"
                  ? "top-full border-t-[var(--surface-sidebar,#1a202c)] border-x-transparent border-b-transparent border-t-[5px] border-x-[5px] border-b-0"
                  : "bottom-full border-b-[var(--surface-sidebar,#1a202c)] border-x-transparent border-t-transparent border-b-[5px] border-x-[5px] border-t-0",
              )}
            />
          </div>,
          document.body,
        )}
    </>
  );
}
