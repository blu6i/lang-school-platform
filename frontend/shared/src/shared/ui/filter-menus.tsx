import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Menu, X } from "lucide-react";

import { cn } from "../lib/utils";
import { Button, IconButton } from "./button";
import { Checkbox } from "./checkbox";

export interface AnchoredDropdownProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  align?: "left" | "right";
  children: React.ReactNode;
}

/** Портал выпадающего меню, позиционируемый относительно якорного DOM-элемента с учётом границ окна. */
export function AnchoredDropdown({
  open,
  anchorEl,
  onClose,
  align = "right",
  children,
}: AnchoredDropdownProps) {
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = React.useState<{
    top: number;
    left?: number;
    right?: number;
  } | null>(null);

  const updatePosition = React.useCallback(() => {
    if (!open || !anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const menuHeight = menuRef.current?.offsetHeight ?? 200;
    const menuWidth = menuRef.current?.offsetWidth ?? 260;
    const gap = 6;
    const openUp =
      rect.bottom + gap + menuHeight > window.innerHeight - 8 &&
      rect.top - gap - menuHeight >= 8;

    const top = openUp
      ? Math.max(8, rect.top - menuHeight - gap)
      : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + gap);

    if (align === "right") {
      const right = Math.max(
        8,
        Math.min(
          window.innerWidth - rect.right,
          window.innerWidth - menuWidth - 8,
        ),
      );
      setCoords({ top, right });
    } else {
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - menuWidth - 8),
      );
      setCoords({ top, left });
    }
  }, [open, anchorEl, align]);

  React.useLayoutEffect(() => {
    if (!open || !anchorEl) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open, anchorEl, updatePosition, children]);

  React.useEffect(() => {
    if (!open) return;

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, anchorEl, onClose, updatePosition]);

  if (!open || !anchorEl || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: "fixed",
        top: coords?.top ?? -9999,
        left: coords?.left,
        right: coords?.right,
        zIndex: 60,
        visibility: coords ? "visible" : "hidden",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface RowActionItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  variant?: "default" | "danger";
  disabled?: boolean;
  onClick: () => void;
}

export interface RowActionsMenuProps {
  title?: string;
  actions: RowActionItem[];
  onClose?: () => void;
  className?: string;
}

export interface RowActionsTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

/** Кнопка-триггер контекстного меню действий строки таблицы. */
export const RowActionsTrigger = React.forwardRef<
  HTMLButtonElement,
  RowActionsTriggerProps
>(({ active = false, className, type = "button", ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cn(
      "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-hover,#f1efea)] hover:text-[var(--text-primary,#1a202c)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)]",
      active &&
        "bg-[var(--surface-hover,#f1efea)] text-[var(--text-primary,#1a202c)]",
      className,
    )}
    {...props}
  >
    <Menu className="size-4" aria-hidden="true" />
  </button>
));
RowActionsTrigger.displayName = "RowActionsTrigger";

/** Выпадающее меню действий для строки таблицы с поддержкой опасных и отключённых пунктов. */
export function RowActionsMenu({
  title = "Действия",
  actions,
  onClose,
  className,
}: RowActionsMenuProps) {
  return (
    <div
      className={cn(
        "flex w-[240px] flex-col gap-1 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-3 shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]",
        className,
      )}
    >
      <div className="flex items-center justify-between pb-1.5 pl-2 pr-1">
        <span className="text-[13px] font-medium leading-[18px] text-[var(--text-secondary,#4a5568)]">
          {title}
        </span>
        {onClose && (
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть меню"
            onClick={onClose}
            icon={<X className="size-4" />}
          />
        )}
      </div>
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          disabled={action.disabled}
          onClick={action.onClick}
          className={cn(
            "flex h-[40px] w-full items-center gap-[10px] rounded-[var(--radius-md,8px)] px-[10px] text-[14px] font-medium leading-[20px] transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50",
            action.variant === "danger"
              ? "text-[var(--status-canceled-fg,#c0392b)] hover:bg-[var(--status-canceled-bg,#fdf0ed)]"
              : "text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f1efea)]",
          )}
        >
          {action.icon && (
            <span className="inline-flex size-5 shrink-0 items-center justify-center">
              {action.icon}
            </span>
          )}
          <span className="truncate">{action.label}</span>
        </button>
      ))}
    </div>
  );
}

export interface TableFilterMenuProps {
  title?: string;
  onClose?: () => void;
  onReset?: () => void;
  onApply?: () => void;
  children: React.ReactNode;
  className?: string;
}

/** Контейнер всплывающей панели фильтров таблицы с кнопками сброса и применения. */
export function TableFilterMenu({
  title = "Выбор фильтра",
  onClose,
  onReset,
  onApply,
  children,
  className,
}: TableFilterMenuProps) {
  return (
    <div
      className={cn(
        "flex w-[340px] flex-col gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-4 shadow-[0px_10px_25px_rgba(26,32,44,0.08)]",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
          {title}
        </span>
        {onClose && (
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть фильтры"
            onClick={onClose}
            icon={<X className="size-4" />}
          />
        )}
      </div>

      <div className="flex flex-col gap-3">{children}</div>

      {(onReset || onApply) && (
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle,#ebe8df)] pt-3">
          {onReset && (
            <Button variant="secondary" size="sm" onClick={onReset}>
              Сбросить
            </Button>
          )}
          {onApply && (
            <Button
              variant="primary"
              size="sm"
              onClick={onApply}
              leadingIcon={<Check className="size-4" />}
            >
              Применить
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export interface FilterSelectOption {
  value: string;
  label: string;
}

export interface FilterSelectDropdownProps {
  options: FilterSelectOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  selectAllLabel?: string;
  className?: string;
}

/** Список опций с чекбоксами и пунктом «Выбрать все» для фильтрации. */
export function FilterSelectDropdown({
  options,
  selectedValues,
  onChange,
  selectAllLabel = "Выбрать все",
  className,
}: FilterSelectDropdownProps) {
  const allSelected =
    options.length > 0 && selectedValues.length === options.length;
  const someSelected =
    selectedValues.length > 0 && selectedValues.length < options.length;

  const handleToggleAll = () => {
    if (allSelected) {
      onChange([]);
    } else {
      onChange(options.map((o) => o.value));
    }
  };

  const handleToggleOption = (val: string) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  return (
    <div
      className={cn(
        "flex w-[324px] flex-col gap-[2px] rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-[6px] shadow-[0px_10px_12.5px_rgba(26,32,44,0.08)] max-h-[240px] overflow-y-auto",
        className,
      )}
    >
      <div
        onClick={handleToggleAll}
        className="flex items-center gap-[10px] rounded-[6px] px-[10px] py-[7px] hover:bg-[var(--surface-hover,#f1efea)] cursor-pointer"
      >
        <Checkbox
          checked={allSelected}
          indeterminate={someSelected}
          onCheckedChange={handleToggleAll}
          onClick={(e) => e.stopPropagation()}
        />
        <span className="text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] select-none">
          {selectAllLabel}
        </span>
      </div>

      {options.map((opt) => {
        const isChecked = selectedValues.includes(opt.value);
        return (
          <div
            key={opt.value}
            onClick={() => handleToggleOption(opt.value)}
            className={cn(
              "flex items-center gap-[10px] rounded-[6px] px-[10px] py-[7px] cursor-pointer transition-colors",
              isChecked
                ? "bg-[var(--surface-hover,#f1efea)]"
                : "hover:bg-[var(--surface-hover,#f1efea)]/60",
            )}
          >
            <Checkbox
              checked={isChecked}
              onCheckedChange={() => handleToggleOption(opt.value)}
              onClick={(e) => e.stopPropagation()}
            />
            <span className="text-[14px] leading-[20px] text-[var(--text-primary,#1a202c)] select-none">
              {opt.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}


export interface MultiSelectFilterFieldProps {
  label?: string;
  placeholder?: string;
  selectAllLabel?: string;
  options: FilterSelectOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  className?: string;
}

/** Поле множественного выбора для фильтров с выпадающим списком чекбоксов и сводкой выбранных значений. */
export function MultiSelectFilterField({
  label,
  placeholder = "Все",
  selectAllLabel = "Выбрать все",
  options,
  selectedValues,
  onChange,
  className,
}: MultiSelectFilterFieldProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const summaryText = React.useMemo(() => {
    if (selectedValues.length === 0) return placeholder;
    const labelByValue = new Map(options.map((opt) => [opt.value, opt.label]));
    const selectedLabels = selectedValues
      .map((val) => labelByValue.get(val))
      .filter((item): item is string => Boolean(item));
    if (selectedLabels.length === 0) return placeholder;
    if (selectedLabels.length <= 2) return selectedLabels.join(", ");
    return `${selectedLabels[0]} и ещё ${selectedLabels.length - 1}`;
  }, [options, placeholder, selectedValues]);

  return (
    <div
      ref={containerRef}
      className={cn("relative flex w-full flex-col gap-[6px]", className)}
    >
      {label && (
        <span className="text-[13px] font-medium leading-[18px] text-[var(--text-secondary,#4a5568)]">
          {label}
        </span>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-[40px] w-full items-center justify-between gap-2 rounded-[var(--radius-md,8px)] border bg-[var(--surface-input,white)] px-[var(--space-sm,12px)] text-left text-[14px] leading-[20px] transition-all cursor-pointer",
          open
            ? "border-2 border-[var(--border-focus,#2d5a4c)] shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]"
            : "border-[var(--border-input,#d9d5ca)] hover:border-[var(--text-muted,#718096)]",
        )}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            selectedValues.length === 0
              ? "text-[var(--text-muted,#718096)]"
              : "text-[var(--text-primary,#1a202c)]",
          )}
        >
          {summaryText}
        </span>
        <ChevronDown
          className={cn(
            "size-5 shrink-0 text-[var(--text-secondary,#4a5568)] transition-transform",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-full">
          <FilterSelectDropdown
            options={options}
            selectedValues={selectedValues}
            onChange={onChange}
            selectAllLabel={selectAllLabel}
            className="w-full"
          />
        </div>
      )}
    </div>
  );
}
