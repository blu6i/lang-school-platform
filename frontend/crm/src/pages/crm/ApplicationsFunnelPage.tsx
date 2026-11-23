import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Copy, Eye, MoreHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  AnchoredDropdown,
  type ApplicationStatus,
  DataTable,
  type DataTableColumn,
  duplicateApplication,
  getApplicationsList,
  type GroupApplication,
  IconButton,
  RowActionsMenu,
  StatusBadge,
  type StatusBadgeStatus,
  takeApplicationInWork,
  useLanguages,
  useLevels,
  useToast,
} from "@lang-school/shared";

const STATUS_BADGE_MAP: Record<ApplicationStatus, StatusBadgeStatus> = {
  new: "new",
  in_review: "in_progress",
  on_hold: "on_hold",
  approved: "enrolled",
  rejected: "rejected",
  canceled: "archived",
};

const STATUS_LABEL_MAP: Record<ApplicationStatus, string> = {
  new: "Новый",
  in_review: "В работе",
  on_hold: "Ожидание",
  approved: "Одобрен",
  rejected: "Отказ",
  canceled: "Отменён",
};

function calculateAge(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const today = new Date();
  let age = today.getFullYear() - y;
  if (
    today.getMonth() < m ||
    (today.getMonth() === m && today.getDate() < d)
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function formatPhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return "—";
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    digits = digits.slice(1);
  }
  if (digits.length !== 10) return raw;
  return `+7 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 10)}`;
}

export function ApplicationsFunnelPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const languages = useLanguages();
  const levels = useLevels();

  const [activeTab, setActiveTab] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [actionsMenu, setActionsMenu] = React.useState<{
    app: GroupApplication;
    anchorEl: HTMLElement;
  } | null>(null);

  const appsQuery = useQuery({
    queryKey: ["admissions", "applications", activeTab],
    queryFn: () =>
      getApplicationsList(
        activeTab === "all" ? undefined : { status: activeTab },
      ),
  });

  const takeInWorkMutation = useMutation({
    mutationFn: (id: number) => takeApplicationInWork(id),
    onSuccess: (updated) => {
      setActionsMenu(null);
      toast.success(`Заявка № ${updated.id} взята в работу.`);
      void queryClient.invalidateQueries({
        queryKey: ["admissions", "applications"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["admissions", "application", updated.id],
      });
    },
    onError: (err: unknown) => {
      setActionsMenu(null);
      const detail = (err as { response?: { data?: { detail?: string } } })
        ?.response?.data?.detail;
      toast.error(detail || "Не удалось взять заявку в работу.");
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: number) => duplicateApplication(id),
    onSuccess: (copy) => {
      setActionsMenu(null);
      toast.success(`Создана копия заявки № ${copy.id}.`);
      void queryClient.invalidateQueries({
        queryKey: ["admissions", "applications"],
      });
      navigate(`/applications/${copy.id}`);
    },
    onError: () => {
      setActionsMenu(null);
      toast.error("Не удалось создать копию заявки.");
    },
  });

  const filtered = React.useMemo(() => {
    const items = appsQuery.data ?? [];
    if (!search.trim()) return items;
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const g = item.guest_applicant;
      const fullName = g
        ? `${g.last_name} ${g.first_name} ${g.middle_name}`.toLowerCase()
        : "";
      return (
        fullName.includes(q) ||
        (g?.phone ?? "").toLowerCase().includes(q) ||
        (g?.email ?? "").toLowerCase().includes(q) ||
        String(item.id).includes(q)
      );
    });
  }, [appsQuery.data, search]);

  const columns: DataTableColumn<GroupApplication>[] = [
    {
      key: "id",
      header: "Номер",
      widthMode: "hug",
      render: (row) => (
        <span className="font-semibold text-[var(--text-primary,#1a202c)]">
          #{row.id}
        </span>
      ),
    },
    {
      key: "applicant",
      header: "Заявитель",
      render: (row) => {
        const g = row.guest_applicant;
        const isMinor = Boolean(
          row.target_guest_child || row.target_client_child,
        );
        const name = g
          ? [g.last_name, g.first_name, g.middle_name].filter(Boolean).join(" ")
          : row.client_applicant
            ? `Клиент #${row.client_applicant}`
            : "—";
        const age = calculateAge(
          row.target_guest_child?.birth_date ?? g?.birth_date,
        );
        const categoryText = isMinor
          ? "Несовершеннолетний"
          : age !== null
            ? age < 18
              ? "Несовершеннолетний"
              : "Взрослый"
            : "—";

        return (
          <button
            type="button"
            onClick={() => navigate(`/applications/${row.id}`)}
            className="flex flex-col text-left cursor-pointer hover:underline"
          >
            <span className="font-medium text-[var(--text-primary,#1a202c)]">
              {name || "—"}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {categoryText} · {age !== null ? `${age} лет` : "—"}
            </span>
          </button>
        );
      },
    },
    {
      key: "contacts",
      header: "Контакты",
      render: (row) => {
        const g = row.guest_applicant;
        return (
          <div className="flex flex-col">
            <span className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
              {formatPhoneDisplay(g?.phone)}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {g?.email || "—"}
            </span>
          </div>
        );
      },
    },
    {
      key: "language_level",
      header: "Язык и уровень",
      render: (row) => {
        const lang = row.target_language
          ? languages.data?.find((l) => l.id === row.target_language)?.name ??
            `Язык #${row.target_language}`
          : "—";
        const lvlObj = row.target_level
          ? levels.data?.find((l) => l.id === row.target_level)
          : undefined;
        const levelText = lvlObj
          ? `${lvlObj.code} — ${lvlObj.name}`
          : row.target_level
            ? `Уровень #${row.target_level}`
            : "—";

        return (
          <div className="flex flex-col">
            <span className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
              {lang}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {levelText}
            </span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => (
        <StatusBadge
          status={STATUS_BADGE_MAP[row.current_status] ?? "new"}
          label={STATUS_LABEL_MAP[row.current_status] ?? row.current_status}
        />
      ),
    },
    {
      key: "actions",
      header: "Действия",
      align: "right",
      widthMode: "hug",
      render: (row) => (
        <IconButton
          variant="ghost"
          size="sm"
          aria-label="Действия с заявкой"
          onClick={(e) => {
            const anchorEl = e.currentTarget;
            setActionsMenu((prev) =>
              prev?.app.id === row.id ? null : { app: row, anchorEl },
            );
          }}
          icon={<MoreHorizontal className="size-4" />}
        />
      ),
    },
  ];

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
            Воронка заявок
          </h2>
          <p className="text-sm text-[var(--text-secondary,#4a5568)]">
            Обработка входящих заявок, подбор групп и конвертация в клиентов.
          </p>
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все" },
          { id: "new", label: "Новые" },
          { id: "in_review", label: "В работе" },
          { id: "on_hold", label: "Ожидание" },
          { id: "approved", label: "Одобренные" },
          { id: "rejected", label: "Отказ" },
        ]}
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Поиск по ФИО, телефону, email или № заявки..."
        emptyText={
          appsQuery.isLoading ? "Загрузка заявок..." : "Заявок пока нет."
        }
        totalItems={filtered.length}
      />

      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <RowActionsMenu
            title={`Заявка #${actionsMenu.app.id}`}
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "open",
                label: "Открыть заявку",
                icon: <Eye className="size-4" />,
                onClick: () => {
                  const id = actionsMenu.app.id;
                  setActionsMenu(null);
                  navigate(`/applications/${id}`);
                },
              },
              {
                id: "take_in_work",
                label: "Взять в работу",
                icon: <Clock className="size-4" />,
                disabled: !actionsMenu.app.can_take_in_work,
                onClick: () => takeInWorkMutation.mutate(actionsMenu.app.id),
              },
              {
                id: "duplicate",
                label: "Создать копию",
                icon: <Copy className="size-4" />,
                onClick: () => duplicateMutation.mutate(actionsMenu.app.id),
              },
            ]}
          />
        )}
      </AnchoredDropdown>
    </section>
  );
}
