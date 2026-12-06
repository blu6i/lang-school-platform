import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Search, X } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  Input,
  StatusBadge,
  formatPhoneDisplay,
  getClients,
  type ClientListItem,
} from "@lang-school/shared";

/**
 * Возвращает статус и подпись бейджа для жизненного цикла клиента.
 *
 * @param status Статус жизненного цикла клиента.
 */
function getClientStatusBadge(status: ClientListItem["lifecycle_status"]) {
  if (status === "active") {
    return { status: "active" as const, label: "Активный" };
  }
  if (status === "archived") {
    return { status: "archived" as const, label: "В архиве" };
  }
  return { status: "draft" as const, label: "Черновик" };
}

export interface RepresentativeSelectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedId?: number | null;
  onSelect: (client: ClientListItem) => void;
}

/**
 * Модальное окно поиска и выбора совершеннолетнего законного представителя.
 */
export function RepresentativeSelectModal({
  open,
  onOpenChange,
  selectedId,
  onSelect,
}: RepresentativeSelectModalProps) {
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearch("");
    }
  }, [open]);

  const adultsQuery = useQuery({
    queryKey: ["users", "clients", "adult-picker", search],
    queryFn: () =>
      getClients({
        category: "adult",
        search: search.trim() || undefined,
      }),
    enabled: open,
  });

  const adults = adultsQuery.data?.results ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(580px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6 shadow-[0px_12px_32px_0px_rgba(26,31,43,0.12)]">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Выбор законного представителя
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-card-subtle,#faf9f5)] hover:text-[var(--text-primary,#1a202c)]"
            aria-label="Закрыть"
          >
            <X className="size-[18px]" />
          </button>
        </div>

        <p className="text-[13px] leading-[18px] text-[var(--text-secondary,#4a5568)]">
          В списке отображаются только совершеннолетние клиенты (18+).
        </p>

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по ФИО или номеру телефона..."
          leadingIcon={
            <Search className="size-4 text-[var(--text-muted,#718096)]" />
          }
        />

        <div className="flex max-h-[300px] flex-col gap-3 overflow-y-auto pr-0.5">
          {adultsQuery.isLoading ? (
            <p className="py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
              Загрузка списка клиентов...
            </p>
          ) : adults.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
              Совершеннолетние клиенты не найдены.
            </p>
          ) : (
            adults.map((client) => {
              const fullName =
                [
                  client.user.last_name,
                  client.user.first_name,
                  client.user.middle_name,
                ]
                  .filter(Boolean)
                  .join(" ") || `Клиент #${client.id}`;
              const phoneText = formatPhoneDisplay(
                client.user.primary_phone || client.user.phone,
                "Телефон не указан",
              );
              const metaText = client.user.email
                ? `${phoneText}  ·  ${client.user.email}`
                : phoneText;
              const badge = getClientStatusBadge(client.lifecycle_status);
              const isSelected = selectedId === client.id;

              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => {
                    onSelect(client);
                    onOpenChange(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-4 rounded-[10px] border px-[14px] py-[12px] text-left transition-colors ${
                    isSelected
                      ? "border-[1.5px] border-[var(--brand-primary,#2d5a4c)] bg-[var(--surface-card-subtle,#faf9f5)]"
                      : "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] hover:border-[var(--brand-primary,#2d5a4c)]"
                  }`}
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                      {fullName}
                    </span>
                    <span className="truncate text-[12px] text-[var(--text-secondary,#4a5568)]">
                      {metaText}
                    </span>
                  </div>
                  <StatusBadge status={badge.status} label={badge.label} />
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-end pt-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface CancelCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmExit: () => void;
}

/**
 * Модальное окно подтверждения выхода со страницы создания профиля клиента без сохранения.
 */
export function CancelCreateModal({
  open,
  onOpenChange,
  onConfirmExit,
}: CancelCreateModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex w-[min(460px,calc(100vw-2rem))] max-w-none flex-col gap-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 shadow-[0px_20px_40px_-10px_rgba(26,32,44,0.14)]">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold leading-6 text-[var(--text-primary,#1a202c)]">
            Отменить создание профиля?
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-card-subtle,#faf9f5)] hover:text-[var(--text-primary,#1a202c)]"
            aria-label="Закрыть"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex items-start gap-3 rounded-[8px] bg-[var(--status-warning-bg,#fdf6ed)] px-[14px] py-3">
          <AlertCircle className="mt-0.5 size-[18px] shrink-0 text-[#b45309]" />
          <p className="text-[13px] leading-[19px] text-[var(--text-primary,#1a202c)]">
            Введённые данные профиля не будут сохранены. Выйти со страницы создания?
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Остаться
          </Button>
          <Button
            type="button"
            variant="danger"
            size="md"
            onClick={onConfirmExit}
          >
            Отменить и выйти
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
