import * as React from "react";
import { X } from "lucide-react";

import { Button, IconButton } from "./button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "./dialog";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  warningTitle?: string;
  warningDescription?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
}

/** Модальное окно подтверждения действия с опциональным блоком предупреждения и состоянием загрузки. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  warningTitle,
  warningDescription,
  confirmLabel = "Подтвердить",
  cancelLabel = "Отмена",
  confirmVariant = "primary",
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(460px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[14px] border border-[#e5e5e3] bg-white p-6 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[18px] font-semibold leading-6 text-[#1c2129]">
            {title}
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            aria-label="Закрыть"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            <X className="size-4 text-[#737a85]" />
          </IconButton>
        </div>

        {(warningTitle || warningDescription) && (
          <div className="flex flex-col gap-1.5 rounded-[8px] border border-[#f2c773] bg-[#fff5e5] px-3.5 py-3">
            {warningTitle && (
              <p className="text-[13px] font-semibold leading-[18px] text-[#a6590d]">
                {warningTitle}
              </p>
            )}
            {warningDescription && (
              <p className="text-[12px] leading-[17px] text-[#8c5214]">
                {warningDescription}
              </p>
            )}
          </div>
        )}

        {description && (
          <p className="text-[13px] leading-[19px] text-[var(--text-secondary,#4a5568)]">
            {description}
          </p>
        )}

        <DialogFooter className="mt-0 flex items-center justify-end gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            size="md"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
