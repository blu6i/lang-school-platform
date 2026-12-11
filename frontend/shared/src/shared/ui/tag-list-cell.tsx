import { Button } from "./button";

export interface TagListCellItem {
  key: string | number;
  label: string;
}

export interface TagListCellProps {
  /** Элементы для отображения в ячейке таблицы. */
  items: TagListCellItem[];
  /** Текст-заглушка при пустом списке. */
  emptyText?: string;
  /** Максимальное количество видимых бейджей до кнопки `+N` (по умолчанию 2). */
  maxVisible?: number;
  /** Обработчик клика по кнопке `+N`. */
  onMoreClick?: () => void;
}

/**
 * Пресет ячейки таблицы для отображения ограниченного списка тегов с кнопкой `+N`.
 */
export function TagListCell({
  items,
  emptyText = "Не указано",
  maxVisible = 2,
  onMoreClick,
}: TagListCellProps) {
  if (items.length === 0) {
    return (
      <span className="text-[12px] text-[var(--text-muted,#718096)]">
        {emptyText}
      </span>
    );
  }

  const visible = items.slice(0, maxVisible);
  const restCount = items.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((item) => (
        <span
          key={item.key}
          className="inline-flex h-[26px] items-center rounded-full border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-2.5 text-[12px] font-semibold text-[var(--text-muted,#718096)]"
        >
          {item.label}
        </span>
      ))}
      {restCount > 0 && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-[26px] px-2.5 text-[12px]"
          onClick={onMoreClick}
        >
          +{restCount}
        </Button>
      )}
    </div>
  );
}
