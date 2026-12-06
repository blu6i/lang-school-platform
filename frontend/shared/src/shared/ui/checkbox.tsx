import * as React from "react";
import { Check } from "lucide-react";

import { cn } from "../lib/utils";

export interface CheckboxProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked?: boolean;
  defaultChecked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  labelClassName?: string;
}

/** Управляемый и неуправляемый чекбокс с поддержкой неопределённого состояния, подписи и описания. */
export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  (
    {
      className,
      checked: controlledChecked,
      defaultChecked = false,
      indeterminate = false,
      onCheckedChange,
      disabled = false,
      label,
      description,
      labelClassName,
      id,
      onClick,
      ...props
    },
    ref,
  ) => {
    const [uncontrolledChecked, setUncontrolledChecked] =
      React.useState(defaultChecked);
    const isControlled = controlledChecked !== undefined;
    const isChecked = isControlled ? controlledChecked : uncontrolledChecked;
    const generatedId = React.useId();
    const controlId = id ?? generatedId;

    const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      if (disabled) return;
      const next = indeterminate ? true : !isChecked;
      if (!isControlled) {
        setUncontrolledChecked(next);
      }
      onCheckedChange?.(next);
    };

    const isActive = isChecked || indeterminate;

    const box = (
      <button
        ref={ref}
        id={controlId}
        type="button"
        role="checkbox"
        aria-checked={indeterminate ? "mixed" : isChecked}
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          "inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          isActive
            ? "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)] hover:bg-[var(--brand-primary-hover,#23473c)]"
            : "border-[1.5px] border-[var(--text-muted,#718096)] bg-[var(--surface-card-base,white)] hover:border-[var(--text-primary,#1a202c)]",
          className,
        )}
        {...props}
      >
        {indeterminate ? (
          <span className="h-[2px] w-2 rounded-[1px] bg-[var(--text-on-dark,#f7fafc)]" />
        ) : isChecked ? (
          <Check className="size-3 stroke-[2.5]" aria-hidden="true" />
        ) : null}
      </button>
    );

    if (!label && !description) {
      return box;
    }

    return (
      <div className="flex items-start gap-[10px]">
        <div className="flex h-5 w-4 shrink-0 items-center">{box}</div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {label && (
            <label
              htmlFor={controlId}
              className={cn(
                "text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] select-none",
                disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                labelClassName,
              )}
            >
              {label}
            </label>
          )}
          {description && (
            <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
              {description}
            </span>
          )}
        </div>
      </div>
    );
  },
);
Checkbox.displayName = "Checkbox";
