import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "../lib/utils";

export interface BackBreadcrumbProps {
  backTo: string;
  backLabel: string;
  currentLabel?: string;
  className?: string;
}

/** Навигационная строка возврата к родительскому разделу с опциональным текущим заголовком. */
export function BackBreadcrumb({
  backTo,
  backLabel,
  currentLabel,
  className,
}: BackBreadcrumbProps) {
  return (
    <nav
      aria-label="Навигация назад"
      className={cn("flex flex-wrap items-center gap-2 text-[14px]", className)}
    >
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 font-medium text-[var(--text-muted,#718096)] transition-colors hover:text-[var(--text-primary,#1a202c)]"
      >
        <ArrowLeft className="size-4" />
        {backLabel}
      </Link>
      {currentLabel && (
        <>
          <span className="text-[var(--text-muted,#718096)]">/</span>
          <span className="font-medium text-[var(--text-primary,#1a202c)]">
            {currentLabel}
          </span>
        </>
      )}
    </nav>
  );
}
