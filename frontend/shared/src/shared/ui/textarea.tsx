import * as React from "react";

import { cn } from "../lib/utils";
import { InputHeader, InputSupportingText } from "./input";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  labelExtra?: React.ReactNode;
  supportingText?: string;
  error?: string;
  containerClassName?: string;
}

/** Многострочное текстовое поле с заголовком, дополнительным слотом шапки, подсказкой и отображением ошибки. */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      labelExtra,
      supportingText,
      error,
      required = false,
      disabled = false,
      readOnly = false,
      placeholder,
      id,
      className,
      containerClassName,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const textareaId = id ?? generatedId;
    const supportingMessage = error ?? supportingText;
    const supportingId = supportingMessage ? `${textareaId}-supporting` : undefined;

    return (
      <div
        className={cn(
          "flex w-full flex-col gap-[var(--space-2xs,4px)]",
          containerClassName,
        )}
      >
        {(label || labelExtra) && (
          <div className="flex items-center justify-between gap-2">
            {label ? (
              <InputHeader
                label={label}
                required={required}
                htmlFor={textareaId}
              />
            ) : (
              <span />
            )}
            {labelExtra}
          </div>
        )}

        <textarea
          ref={ref}
          id={textareaId}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={disabled || readOnly ? "—" : placeholder}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={supportingId}
          className={cn(
            "w-full rounded-[var(--radius-md,8px)] border px-[var(--space-sm,12px)] py-2.5 text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] placeholder:text-[var(--text-muted,#718096)] outline-none transition-all",
            disabled
              ? "cursor-not-allowed border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)]"
              : readOnly
                ? "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)]"
                : error
                  ? "border-[var(--status-canceled-fg,#c0392b)] bg-[var(--surface-input,white)] focus:border-2 focus:border-[var(--status-canceled-fg,#c0392b)] focus:shadow-[0px_0px_0px_3px_rgba(192,57,43,0.16)]"
                  : "border-[var(--border-input,#d9d5ca)] bg-[var(--surface-input,white)] focus:border-2 focus:border-[var(--border-focus,#2d5a4c)] focus:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]",
            className,
          )}
          {...props}
        />

        {supportingMessage && (
          <InputSupportingText
            id={supportingId}
            message={supportingMessage}
            variant={error ? "error" : "info"}
          />
        )}
      </div>
    );
  },
);

Textarea.displayName = "Textarea";
