import * as React from "react";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
} from "lucide-react";

import { cn } from "../lib/utils";

export interface InputHeaderProps {
  label: string;
  required?: boolean;
  htmlFor?: string;
  className?: string;
}

export function InputHeader({
  label,
  required = false,
  htmlFor,
  className,
}: InputHeaderProps) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(
        "flex items-center gap-[var(--space-2xs,4px)] text-[13px] font-medium leading-[18px] text-[var(--text-secondary,#4a5568)]",
        className,
      )}
    >
      <span>{label}</span>
      {required && (
        <span className="text-[var(--status-canceled-fg,#c0392b)]" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

export interface InputSupportingTextProps {
  message?: string;
  variant?: "info" | "error";
  className?: string;
}

export function InputSupportingText({
  message,
  variant = "info",
  className,
}: InputSupportingTextProps) {
  if (!message) return null;

  return (
    <div className={cn("flex items-center gap-[6px] text-[12px] leading-[16px]", className)}>
      {variant === "error" && (
        <AlertCircle
          className="size-[14px] shrink-0 text-[var(--status-canceled-fg,#c0392b)]"
          aria-hidden="true"
        />
      )}
      <p
        className={cn(
          "min-w-0 flex-1 break-words",
          variant === "error"
            ? "text-[var(--status-canceled-fg,#c0392b)]"
            : "text-[var(--text-muted,#718096)]",
        )}
      >
        {message}
      </p>
    </div>
  );
}

export type InputFieldType =
  | "text"
  | "select"
  | "password"
  | "login"
  | "email"
  | "phone"
  | "date"
  | "time";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  required?: boolean;
  supportingText?: string;
  error?: string;
  locked?: boolean;
  fieldType?: InputFieldType;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  options?: SelectOption[];
  containerClassName?: string;
  controlClassName?: string;
}

const DEFAULT_PLACEHOLDERS: Record<InputFieldType, string> = {
  text: "Введите текст",
  select: "Выберите значение",
  password: "Введите пароль",
  login: "Введите логин",
  email: "example@mail.ru",
  phone: "(___) ___-__-__",
  date: "__.__.____",
  time: "__:__",
};

function formatPhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 10);
  if (!digits) return "";
  const p1 = digits.slice(0, 3);
  const p2 = digits.slice(3, 6);
  const p3 = digits.slice(6, 8);
  const p4 = digits.slice(8, 10);
  let out = `(${p1}`;
  if (p1.length === 3) out += ")";
  if (p2) out += ` ${p2}`;
  if (p3) out += `-${p3}`;
  if (p4) out += `-${p4}`;
  return out;
}

function formatDateDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (!digits) return "";
  const d = digits.slice(0, 2);
  const m = digits.slice(2, 4);
  const y = digits.slice(4, 8);
  let out = d;
  if (m) out += `.${m}`;
  if (y) out += `.${y}`;
  return out;
}

function formatTimeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (!digits) return "";
  const h = digits.slice(0, 2);
  const m = digits.slice(2, 4);
  return m ? `${h}:${m}` : h;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      containerClassName,
      controlClassName,
      type = "text",
      fieldType,
      label,
      required,
      supportingText,
      error,
      locked = false,
      disabled = false,
      readOnly,
      leadingIcon,
      trailingIcon,
      options,
      placeholder,
      id,
      value,
      onChange,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const [showPassword, setShowPassword] = React.useState(false);

    const resolvedFieldType: InputFieldType =
      fieldType ??
      (type === "password"
        ? "password"
        : type === "email"
          ? "email"
          : "text");

    const isError = Boolean(error);
    const isLocked = locked;
    const isReadOnly = readOnly || isLocked;

    const resolvedLeadingIcon = React.useMemo(() => {
      if (leadingIcon !== undefined) return leadingIcon;
      switch (resolvedFieldType) {
        case "password":
          return <Lock className="size-5 text-[var(--text-muted,#718096)]" />;
        case "login":
          return <User className="size-5 text-[var(--text-muted,#718096)]" />;
        case "email":
          return <Mail className="size-5 text-[var(--text-muted,#718096)]" />;
        case "phone":
          return <Phone className="size-5 text-[var(--text-muted,#718096)]" />;
        case "date":
          return <Calendar className="size-5 text-[var(--text-muted,#718096)]" />;
        case "time":
          return <Clock className="size-5 text-[var(--text-muted,#718096)]" />;
        default:
          return null;
      }
    }, [leadingIcon, resolvedFieldType]);

    const handleMaskedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!onChange) return;
      if (resolvedFieldType === "phone") {
        e.target.value = formatPhoneDigits(e.target.value);
      } else if (resolvedFieldType === "date") {
        e.target.value = formatDateDigits(e.target.value);
      } else if (resolvedFieldType === "time") {
        e.target.value = formatTimeDigits(e.target.value);
      }
      onChange(e);
    };

    const controlBaseClasses = cn(
      "flex h-[40px] w-full items-center gap-[var(--space-xs,8px)] rounded-[var(--radius-md,8px)] px-[var(--space-sm,12px)] text-[14px] leading-[20px] transition-all",
      disabled
        ? "bg-[var(--status-completed-bg,#f3f4f6)] border border-[var(--border-subtle,#ebe8df)] text-[var(--text-muted,#718096)] opacity-85 cursor-not-allowed"
        : isLocked
          ? "bg-[var(--surface-card-subtle,#faf9f5)] border border-dashed border-[var(--border-input,#d9d5ca)] text-[var(--text-primary,#1a202c)]"
          : isError
            ? "bg-[var(--surface-input,white)] border-[1.5px] border-[var(--status-canceled-fg,#c0392b)] shadow-[0px_0px_0px_3px_rgba(192,57,43,0.12)] text-[var(--text-primary,#1a202c)]"
            : "bg-[var(--surface-input,white)] border border-[var(--border-input,#d9d5ca)] text-[var(--text-primary,#1a202c)] focus-within:border-2 focus-within:border-[var(--border-focus,#2d5a4c)] focus-within:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]",
      controlClassName,
    );

    const resolvedPlaceholder =
      placeholder ?? DEFAULT_PLACEHOLDERS[resolvedFieldType];

    const htmlInputType =
      resolvedFieldType === "password"
        ? showPassword
          ? "text"
          : "password"
        : resolvedFieldType === "email"
          ? "email"
          : resolvedFieldType === "phone"
            ? "tel"
            : type === "password" || type === "email" || type === "number" || type === "search"
              ? type
              : "text";

    const controlElement =
      resolvedFieldType === "select" ? (
        <div className={cn(controlBaseClasses, "relative", className)}>
          {resolvedLeadingIcon && (
            <span className="inline-flex shrink-0 items-center">{resolvedLeadingIcon}</span>
          )}
          <select
            id={inputId}
            disabled={disabled || isLocked}
            value={value as string | undefined}
            onChange={onChange as unknown as React.ChangeEventHandler<HTMLSelectElement>}
            className="w-full appearance-none bg-transparent pr-6 text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] outline-none disabled:cursor-not-allowed"
          >
            {resolvedPlaceholder && (
              <option value="" disabled>
                {resolvedPlaceholder}
              </option>
            )}
            {options?.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none size-5 shrink-0 text-[var(--text-secondary,#4a5568)]"
            aria-hidden="true"
          />
        </div>
      ) : (
        <div className={cn(controlBaseClasses, className)}>
          {resolvedLeadingIcon && (
            <span className="inline-flex shrink-0 items-center">{resolvedLeadingIcon}</span>
          )}

          {resolvedFieldType === "phone" && (
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[14px] leading-[20px] text-[var(--text-secondary,#4a5568)]">
                +7
              </span>
              <span className="h-5 w-px bg-[var(--border-input,#d9d5ca)]" aria-hidden="true" />
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            type={htmlInputType}
            disabled={disabled}
            readOnly={isReadOnly}
            value={value}
            onChange={handleMaskedChange}
            placeholder={resolvedPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] placeholder:text-[var(--text-muted,#718096)] outline-none disabled:cursor-not-allowed"
            {...props}
          />

          {resolvedFieldType === "password" && (
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onClick={() => setShowPassword((prev) => !prev)}
              className="inline-flex shrink-0 items-center text-[var(--text-muted,#718096)] hover:text-[var(--text-primary,#1a202c)] disabled:pointer-events-none"
              aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
            >
              {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          )}

          {(resolvedFieldType === "date" || resolvedFieldType === "time") && !trailingIcon && (
            <ChevronDown
              className="size-5 shrink-0 text-[var(--text-secondary,#4a5568)]"
              aria-hidden="true"
            />
          )}

          {trailingIcon && (
            <span className="inline-flex shrink-0 items-center">{trailingIcon}</span>
          )}
        </div>
      );

    // If used as a standalone input without header/supporting text, return control directly
    if (!label && !supportingText && !error) {
      return controlElement;
    }

    return (
      <div className={cn("flex w-full flex-col gap-[6px]", containerClassName)}>
        {label && (
          <InputHeader label={label} required={required} htmlFor={inputId} />
        )}
        {controlElement}
        <InputSupportingText
          message={error ?? supportingText}
          variant={error ? "error" : "info"}
        />
      </div>
    );
  },
);
Input.displayName = "Input";
