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

import { unformat, useMask } from "@react-input/mask";

import { formatPhoneMask, formatPhoneMaskWithSlots } from "../lib/phone";
import { cn } from "../lib/utils";
import { CalendarDatePicker } from "./calendar";

export interface InputHeaderProps {
  label: string;
  required?: boolean;
  htmlFor?: string;
  className?: string;
}

/** Заголовок (label) поля ввода с необязательным индикатором обязательности. */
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
  id?: string;
  message?: string;
  variant?: "info" | "error";
  className?: string;
}

/** Вспомогательный текст или сообщение об ошибке под полем ввода. */
export function InputSupportingText({
  id,
  message,
  variant = "info",
  className,
}: InputSupportingTextProps) {
  if (!message) return null;

  return (
    <div id={id} className={cn("flex items-center gap-[6px] text-[12px] leading-[16px]", className)}>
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

/**
 * Форматирует строку цифр или ISO-дату в формат ДД.ММ.ГГГГ по мере ввода.
 *
 * @param raw Исходная строка ввода или ISO-дата.
 */
function formatDateDigits(raw: string): string {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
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

/**
 * Преобразует строку даты в формате ДД.ММ.ГГГГ в объект Date с проверкой календарной корректности.
 *
 * @param ruDate Дата в формате ДД.ММ.ГГГГ.
 */
function parseRuDateToDate(ruDate: string): Date | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(ruDate.trim());
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]) - 1;
  const y = Number(match[3]);
  const dt = new Date(y, m, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

/**
 * Форматирует объект Date в строку формата ДД.ММ.ГГГГ.
 *
 * @param date Объект даты.
 */
function formatDateToRu(date: Date): string {
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = date.getFullYear();
  return `${d}.${m}.${y}`;
}

/**
 * Форматирует введённые цифры времени в формат ЧЧ:ММ.
 *
 * @param raw Исходная строка времени.
 */
function formatTimeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (!digits) return "";
  const h = digits.slice(0, 2);
  const m = digits.slice(2, 4);
  return m ? `${h}:${m}` : h;
}

/**
 * Форматирует строку времени по маске `__:__` с подстановкой символов-заполнителей.
 *
 * @param raw Исходная строка времени.
 */
function formatTimeMaskWithSlots(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  const padded = digits.padEnd(4, "_");
  return `${padded.slice(0, 2)}:${padded.slice(2, 4)}`;
}

/** Универсальное поле ввода с поддержкой типов (текст, пароль, email, телефон, дата, время, select), масок и валидации. */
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
    const [calendarOpen, setCalendarOpen] = React.useState(false);
    const wrapperRef = React.useRef<HTMLDivElement>(null);
    const internalInputRef = React.useRef<HTMLInputElement | null>(null);

    const resolvedFieldType: InputFieldType =
      fieldType ??
      (type === "password"
        ? "password"
        : type === "email"
          ? "email"
          : "text");

    const phoneMaskOptions = React.useMemo(
      () => ({
        mask: "(___) ___-__-__",
        replacement: { _: /\d/ },
      }),
      [],
    );

    const phoneMaskRef = useMask({
      ...phoneMaskOptions,
      showMask: true,
      track: ({ inputType, data }) => {
        if (inputType !== "insert" || !data) return data;
        const trimmed = data.trim();
        if (trimmed.startsWith("+7")) {
          return trimmed.slice(2).replace(/\D/g, "").slice(0, 10);
        }
        const digits = trimmed.replace(/\D/g, "");
        if (
          digits.length >= 11 &&
          (digits.startsWith("7") || digits.startsWith("8"))
        ) {
          return digits.slice(1, 11);
        }
        return data;
      },
    });

    const timeMaskOptions = React.useMemo(
      () => ({
        mask: "__:__",
        replacement: { _: /\d/ },
      }),
      [],
    );

    const timeMaskRef = useMask({
      ...timeMaskOptions,
      showMask: true,
    });

    const setMergedRef = React.useCallback(
      (node: HTMLInputElement | null) => {
        internalInputRef.current = node;
        if (resolvedFieldType === "phone") {
          phoneMaskRef.current = node as HTMLInputElement;
        } else if (resolvedFieldType === "time") {
          timeMaskRef.current = node as HTMLInputElement;
        }
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
        }
      },
      [ref],
    );

    React.useEffect(() => {
      if (!calendarOpen) return;
      const handleOutside = (e: MouseEvent) => {
        if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
          setCalendarOpen(false);
        }
      };
      document.addEventListener("mousedown", handleOutside);
      return () => document.removeEventListener("mousedown", handleOutside);
    }, [calendarOpen]);


    const isError = Boolean(error);
    const isLocked = locked;
    const isReadOnly = readOnly || isLocked;
    const isNonEditable = disabled || isReadOnly;

    const displayValue = React.useMemo(() => {
      if (value === undefined || value === null) return value;
      const str = String(value);
      if (resolvedFieldType === "phone") {
        return isNonEditable ? formatPhoneMask(str) : formatPhoneMaskWithSlots(str);
      }
      if (resolvedFieldType === "date") return formatDateDigits(str);
      if (resolvedFieldType === "time") {
        return isNonEditable ? formatTimeDigits(str) : formatTimeMaskWithSlots(str);
      }
      return value;
    }, [value, resolvedFieldType, isNonEditable]);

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

    const snapMaskCaret = (el: HTMLInputElement) => {
      if (
        (resolvedFieldType !== "phone" && resolvedFieldType !== "time") ||
        isNonEditable
      ) {
        return;
      }
      const firstEmptyIdx = el.value.indexOf("_");
      if (firstEmptyIdx === -1) return;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      if (start === end && start > firstEmptyIdx) {
        el.setSelectionRange(firstEmptyIdx, firstEmptyIdx);
      }
    };

    const handleMaskFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      props.onFocus?.(e);
      const target = e.currentTarget;
      requestAnimationFrame(() => snapMaskCaret(target));
    };

    const handleMaskClick = (e: React.MouseEvent<HTMLInputElement>) => {
      props.onClick?.(e);
      snapMaskCaret(e.currentTarget);
    };

    const handleMaskedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!onChange) return;
      if (resolvedFieldType === "phone") {
        const digits = unformat(e.target.value, phoneMaskOptions);
        if (!digits) {
          e.target.value = "";
        }
      } else if (resolvedFieldType === "date") {
        e.target.value = formatDateDigits(e.target.value);
      } else if (resolvedFieldType === "time") {
        const digits = unformat(e.target.value, timeMaskOptions);
        if (!digits) {
          e.target.value = "";
        }
      }
      onChange(e);
    };

    const handleCalendarSelect = (selectedDate: Date) => {
      const formatted = formatDateToRu(selectedDate);
      if (onChange) {
        const syntheticEvent = {
          target: { value: formatted },
          currentTarget: { value: formatted },
        } as React.ChangeEvent<HTMLInputElement>;
        onChange(syntheticEvent);
      }
      setCalendarOpen(false);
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

    const resolvedPlaceholder = isNonEditable
      ? "—"
      : placeholder ?? DEFAULT_PLACEHOLDERS[resolvedFieldType];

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

    const parsedDateValue =
      resolvedFieldType === "date" && typeof displayValue === "string"
        ? parseRuDateToDate(displayValue)
        : null;

    const controlElement =
      resolvedFieldType === "select" ? (
        <div className={cn(controlBaseClasses, "relative px-0", className)}>
          {resolvedLeadingIcon && (
            <span className="pointer-events-none inline-flex shrink-0 items-center pl-[var(--space-sm,12px)]">
              {resolvedLeadingIcon}
            </span>
          )}
          <select
            id={inputId}
            disabled={disabled || isLocked}
            value={value as string | undefined}
            onChange={onChange as unknown as React.ChangeEventHandler<HTMLSelectElement>}
            className={cn(
              "h-full w-full flex-1 cursor-pointer appearance-none bg-transparent pr-9 text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] outline-none disabled:cursor-not-allowed",
              !resolvedLeadingIcon && "pl-[var(--space-sm,12px)]",
            )}
          >
            {resolvedPlaceholder && !options?.some((opt) => opt.value === "") && (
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
            className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-[var(--text-secondary,#4a5568)]"
            aria-hidden="true"
          />
        </div>
      ) : (
        <div ref={wrapperRef} className="relative w-full">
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
              ref={setMergedRef}
              id={inputId}
              type={htmlInputType}
              disabled={disabled}
              readOnly={isReadOnly}
              value={displayValue}
              onChange={handleMaskedChange}
              placeholder={resolvedPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] placeholder:text-[var(--text-muted,#718096)] outline-none disabled:cursor-not-allowed"
              {...props}
              onFocus={handleMaskFocus}
              onClick={handleMaskClick}
            />

            {resolvedFieldType === "password" && (
              <button
                type="button"
                tabIndex={-1}
                disabled={disabled}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex shrink-0 items-center text-[var(--text-muted,#718096)] hover:text-[var(--text-primary,#1a202c)] disabled:pointer-events-none cursor-pointer"
                aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
              >
                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            )}

            {resolvedFieldType === "date" && !trailingIcon && (
              <button
                type="button"
                tabIndex={-1}
                disabled={disabled || isReadOnly}
                onClick={() => setCalendarOpen((prev) => !prev)}
                className="inline-flex shrink-0 items-center text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)] disabled:pointer-events-none cursor-pointer"
                aria-label="Открыть календарь"
              >
                <ChevronDown
                  className={cn(
                    "size-5 transition-transform",
                    calendarOpen && "rotate-180",
                  )}
                />
              </button>
            )}

            {trailingIcon && (
              <span className="inline-flex shrink-0 items-center">{trailingIcon}</span>
            )}
          </div>

          {resolvedFieldType === "date" && calendarOpen && !disabled && !isReadOnly && (
            <div className="absolute left-0 top-full z-50 mt-2">
              <CalendarDatePicker
                value={parsedDateValue}
                onChange={handleCalendarSelect}
                onClose={() => setCalendarOpen(false)}
              />
            </div>
          )}
        </div>
      );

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
