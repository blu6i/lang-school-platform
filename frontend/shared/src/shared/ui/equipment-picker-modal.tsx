import * as React from "react";
import { Search, X } from "lucide-react";

import type { ClassroomEquipment } from "../../entities/dictionaries/types";
import { Button, IconButton } from "./button";
import { Checkbox } from "./checkbox";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "./dialog";
import { Input } from "./input";

export interface EquipmentPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  options: ClassroomEquipment[];
  selectedIds: number[];
  onConfirm: (selectedIds: number[]) => void;
}

/** Модальное окно множественного выбора оборудования аудитории с поиском по названию и коду. */
export function EquipmentPickerModal({
  open,
  onOpenChange,
  title = "Выбор оборудования",
  options,
  selectedIds,
  onConfirm,
}: EquipmentPickerModalProps) {
  const [search, setSearch] = React.useState("");
  const [draftIds, setDraftIds] = React.useState<number[]>(selectedIds);

  React.useEffect(() => {
    if (open) {
      setDraftIds(selectedIds);
      setSearch("");
    }
  }, [open, selectedIds]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return options.filter(
      (item) =>
        item.is_active &&
        (!q ||
          item.name.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q)),
    );
  }, [options, search]);

  const toggleItem = (id: number) => {
    setDraftIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(520px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[14px] border border-[#e5e5e3] bg-white p-6 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[#1c2129]">
            {title}
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть"
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4 text-[#737a85]" />
          </IconButton>
        </div>

        <Input
          placeholder="Поиск оборудования по названию или коду..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leadingIcon={<Search className="size-4 text-[#718096]" />}
        />

        <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
              Оборудование не найдено.
            </p>
          ) : (
            filtered.map((item) => {
              const checked = draftIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-2.5 transition-colors hover:bg-[var(--surface-hover,#f1efea)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleItem(item.id)}
                    />
                    <span className="truncate text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                      {item.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-[12px] text-[var(--text-muted,#718096)]">
                    {item.code}
                  </span>
                </label>
              );
            })
          )}
        </div>

        <DialogFooter className="mt-0 flex items-center justify-end gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => {
              onConfirm(draftIds);
              onOpenChange(false);
            }}
          >
            Сохранить ({draftIds.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
