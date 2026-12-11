import * as React from "react";
import { ChevronLeft, ChevronRight, Filter, Search } from "lucide-react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { AnchoredDropdown } from "./filter-menus";
import { Input } from "./input";

export interface DataTableFilterTab {
  id: string;
  label: string;
  count?: number;
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  widthMode?: "fill" | "hug" | "fixed";
  width?: string;
  align?: "left" | "center" | "right";
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowKey: (row: T, index: number) => string;
  headerTitle?: React.ReactNode;
  tabs?: DataTableFilterTab[];
  activeTabId?: string;
  onTabChange?: (tabId: string) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  onFilterClick?: () => void;
  filterOpen?: boolean;
  onFilterClose?: () => void;
  filterMenu?: React.ReactNode;
  filterChips?: React.ReactNode;
  page?: number;
  totalPages?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  emptyText?: string;
  className?: string;
}

/** Универсальная таблица данных с вкладками фильтрации, поиском, выпадающим меню фильтров и пагинацией. */
export function DataTable<T>({
  data,
  columns,
  getRowKey,
  headerTitle,
  tabs,
  activeTabId,
  onTabChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Поиск по названию, коду или преподавателю...",
  onFilterClick,
  filterOpen = false,
  onFilterClose,
  filterMenu,
  filterChips,
  page = 1,
  totalPages = 1,
  totalItems,
  onPageChange,
  emptyText = "Нет данных для отображения",
  className,
}: DataTableProps<T>) {
  const filterButtonRef = React.useRef<HTMLButtonElement | null>(null);

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]",
        className,
      )}
    >
      {tabs && tabs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-5 py-3">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange?.(tab.id)}
                className={cn(
                  "inline-flex h-[34px] items-center gap-2 rounded-[8px] px-3 text-[13px] font-medium transition-colors cursor-pointer",
                  isActive
                    ? "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]"
                    : "text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)]",
                )}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none",
                      isActive
                        ? "bg-white/20 text-[var(--text-on-dark,#f7fafc)]"
                        : "bg-[var(--surface-hover,#f1efea)] text-[var(--text-muted,#718096)]",
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {(headerTitle || onSearchChange || onFilterClick || filterChips) && (
        <div className="flex flex-col gap-2.5 border-b border-[var(--border-subtle,#ebe8df)] px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {headerTitle && (
              <div className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
                {headerTitle}
              </div>
            )}
            <div
              className={cn(
                "flex flex-wrap items-center gap-2.5",
                !headerTitle && "flex-1 justify-between",
              )}
            >
              {onSearchChange && (
                <div className="min-w-[240px] flex-1 max-w-[380px]">
                  <Input
                    value={searchValue ?? ""}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    leadingIcon={
                      <Search className="size-4 text-[var(--text-muted,#718096)]" />
                    }
                  />
                </div>
              )}
              {onFilterClick && (
                <>
                  <Button
                    ref={filterButtonRef}
                    variant="secondary"
                    size="md"
                    onClick={onFilterClick}
                    leadingIcon={<Filter className="size-4" />}
                  >
                    Фильтры
                  </Button>
                  {filterMenu && (
                    <AnchoredDropdown
                      open={filterOpen}
                      anchorEl={filterButtonRef.current}
                      onClose={() => onFilterClose?.()}
                      align="right"
                    >
                      {filterMenu}
                    </AnchoredDropdown>
                  )}
                </>
              )}
            </div>
          </div>
          {filterChips && (
            <div className="flex flex-wrap items-center gap-2">{filterChips}</div>
          )}
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  style={col.width ? { width: col.width } : undefined}
                  className={cn(
                    "h-[40px] px-4 text-[12px] font-semibold text-[var(--text-muted,#718096)] whitespace-nowrap",
                    col.widthMode === "hug" && "w-px",
                    col.align === "center" && "text-center",
                    col.align === "right" && "text-right",
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle,#ebe8df)]">
            {data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-[14px] text-[var(--text-muted,#718096)]"
                >
                  {emptyText}
                </td>
              </tr>
            ) : (
              data.map((row, idx) => (
                <tr
                  key={getRowKey(row, idx)}
                  className="transition-colors hover:bg-[var(--surface-hover,#f1efea)]/50"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "h-[56px] px-4 py-2 text-[14px] text-[var(--text-primary,#1a202c)] align-middle",
                        col.align === "center" && "text-center",
                        col.align === "right" && "text-right",
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {(totalItems !== undefined || totalPages >= 1) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle,#ebe8df)] px-5 py-3 text-[13px] text-[var(--text-secondary,#4a5568)]">
          <span>
            {totalItems !== undefined
              ? `Показано ${data.length} из ${totalItems}`
              : `Страница ${page} из ${totalPages}`}
          </span>
          {totalPages >= 1 && (
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="size-8 px-0"
                aria-label="Предыдущая страница"
                disabled={!onPageChange || page <= 1}
                onClick={() => onPageChange?.(page - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPageChange?.(p)}
                  className={cn(
                    "inline-flex size-8 items-center justify-center rounded-[8px] text-[13px] font-medium transition-colors",
                    onPageChange ? "cursor-pointer" : "cursor-default",
                    p === page
                      ? "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]"
                      : "text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)]",
                  )}
                >
                  {p}
                </button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                className="size-8 px-0"
                aria-label="Следующая страница"
                disabled={!onPageChange || page >= totalPages}
                onClick={() => onPageChange?.(page + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
