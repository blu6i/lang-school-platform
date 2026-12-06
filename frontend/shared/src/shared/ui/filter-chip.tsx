import * as React from "react";
import { X } from "lucide-react";

import { cn } from "../lib/utils";

export interface FilterChipProps {
  label: string;
  value: string;
  onRemove?: () => void;
  disabled?: boolean;
  className?: string;
}

/** Чип активного фильтра в формате «Название: Значение» с кнопкой удаления. */
export function FilterChip({
  label,
  value,
  onRemove,
  disabled = false,
  className,
}: FilterChipProps) {
  return (
    <div
      className={cn(
        "inline-flex h-[30px] items-center gap-[6px] rounded-full border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] py-[4px] pl-[10px] pr-[8px] text-[12px] leading-none transition-colors",
        !disabled &&
          "hover:border-[var(--brand-primary,#2d5a4c)] focus-within:border-[var(--brand-primary,#2d5a4c)]",
        disabled && "opacity-60 cursor-not-allowed",
        className,
      )}
    >
      <span className="text-[var(--text-muted,#718096)] whitespace-nowrap">
        {label}:
      </span>
      <span className="font-medium text-[var(--text-primary,#1a202c)] whitespace-nowrap">
        {value}
      </span>
      {onRemove && (
        <button
          type="button"
          disabled={disabled}
          onClick={onRemove}
          aria-label={`Удалить фильтр ${label}: ${value}`}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[var(--text-muted,#718096)] transition-colors hover:bg-[var(--surface-hover,#f1efea)] hover:text-[var(--text-primary,#1a202c)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] disabled:pointer-events-none"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
