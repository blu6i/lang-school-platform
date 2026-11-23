import * as React from "react";
import { Check, X } from "lucide-react";

import { cn } from "../lib/utils";
import { Button, IconButton } from "./button";
import { Checkbox } from "./checkbox";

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
