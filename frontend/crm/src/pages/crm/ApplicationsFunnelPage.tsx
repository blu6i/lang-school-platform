import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Copy, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  AnchoredDropdown,
  type ApplicationStatus,
  ContactInfo,
  DataTable,
  type DataTableColumn,
  duplicateApplication,
  extractApiError,
  formatIsoDateTimeRu,
  getApplicationsList,
  type GroupApplication,
  PersonShortName,
  RowActionsMenu,
  RowActionsTrigger,
  StatusBadge,
  type StatusBadgeStatus,
  takeApplicationInWork,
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

const APPLICATION_TYPE_MAP: Record<
  string,
  { title: string; subtitle: string }
> = {
  website: { title: "Первичная", subtitle: "Заявка с сайта" },
  cabinet: { title: "Повторная", subtitle: "Заявка через ЛК клиента" },
  crm: { title: "Повторная", subtitle: "Заявка через CRM" },
};

/** Страница воронки заявок с фильтрацией по статусам, поиском и быстрыми действиями. */
export function ApplicationsFunnelPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [actionsMenu, setActionsMenu] = React.useState<{
    app: GroupApplication;
    anchorEl: HTMLElement;
  } | null>(null);

  const allAppsQuery = useQuery({
    queryKey: ["admissions", "applications", "all"],
    queryFn: () => getApplicationsList(),
  });

  const appsQuery = useQuery({
    queryKey: ["admissions", "applications", activeTab],
    queryFn: () =>
      getApplicationsList(
        activeTab === "all" ? undefined : { status: activeTab },
      ),
  });

  const statusCounts = React.useMemo(() => {
    const items = allAppsQuery.data ?? [];
    const counts = {
      all: items.length,
      new: 0,
      in_review: 0,
      on_hold: 0,
      approved: 0,
      rejected: 0,
    };
    for (const item of items) {
      if (item.current_status in counts) {
        counts[item.current_status as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [allAppsQuery.data]);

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
      toast.error(extractApiError(err, "Не удалось взять заявку в работу."));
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
        <span className="text-[var(--text-primary,#1a202c)]">
          #{row.id}
        </span>
      ),
    },
    {
      key: "applicant",
      header: "Заявитель",
      render: (row) => {
        const g = row.guest_applicant;

        return (
          <button
            type="button"
            onClick={() => navigate(`/applications/${row.id}`)}
            className="flex flex-col text-left cursor-pointer hover:underline"
          >
            <span className="font-medium text-[var(--text-primary,#1a202c)]">
              {g ? (
                <PersonShortName user={g} />
              ) : row.client_applicant ? (
                `Клиент #${row.client_applicant}`
              ) : (
                "—"
              )}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {formatIsoDateTimeRu(row.submitted_at)}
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
        return <ContactInfo phone={g?.phone} email={g?.email} />;
      },
    },
    {
      key: "application_type",
      header: "Тип заявки",
      render: (row) => {
        const typeInfo = APPLICATION_TYPE_MAP[row.submission_channel] ?? {
          title: row.submission_channel || "—",
          subtitle: "—",
        };

        return (
          <div className="flex flex-col">
            <span className="font-medium text-[var(--text-primary,#1a202c)]">
              {typeInfo.title}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {typeInfo.subtitle}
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
        <RowActionsTrigger
          aria-label="Действия с заявкой"
          active={actionsMenu?.app.id === row.id}
          onClick={(e) => {
            const anchorEl = e.currentTarget;
            setActionsMenu((prev) =>
              prev?.app.id === row.id ? null : { app: row, anchorEl },
            );
          }}
        />
      ),
    },
  ];

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-bold text-[var(--text-primary,#1a202c)]">
            Заявки
          </h1>
        </div>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все", count: statusCounts.all },
          { id: "new", label: "Новые", count: statusCounts.new },
          { id: "in_review", label: "В работе", count: statusCounts.in_review },
          { id: "on_hold", label: "Ожидание", count: statusCounts.on_hold },
          { id: "approved", label: "Одобренные", count: statusCounts.approved },
          { id: "rejected", label: "Отказ", count: statusCounts.rejected },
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
            title="Действия с заявкой"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "open",
                label: "Открыть запись",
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
