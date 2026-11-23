import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import {
  type ApplicationStatus,
  Button,
  DataTable,
  type DataTableColumn,
  getApplicationsList,
  type GroupApplication,
  StatusBadge,
  type StatusBadgeStatus,
  useLanguages,
} from "@lang-school/shared";

const STATUS_BADGE_MAP: Record<ApplicationStatus, StatusBadgeStatus> = {
  new: "new",
  in_progress: "in_progress",
  approved: "enrolled",
  enrolled: "enrolled",
  rejected: "rejected",
  canceled: "archived",
};

const STATUS_LABEL_MAP: Record<ApplicationStatus, string> = {
  new: "Новая",
  in_progress: "В работе",
  approved: "Одобрена",
  enrolled: "Зачислен",
  rejected: "Отказ",
  canceled: "Отменена",
};

export function ApplicationsFunnelPage() {
  const navigate = useNavigate();
  const languages = useLanguages();

  const [activeTab, setActiveTab] = React.useState("all");
  const [search, setSearch] = React.useState("");

  const appsQuery = useQuery({
    queryKey: ["admissions", "applications", activeTab],
    queryFn: () =>
      getApplicationsList(
        activeTab === "all" ? undefined : { status: activeTab },
      ),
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
      header: "№",
      widthMode: "hug",
      render: (row) => (
        <span className="font-semibold text-[var(--text-primary,#1a202c)]">
          #{row.id}
        </span>
      ),
    },
    {
      key: "applicant",
      header: "Заявитель и контакты",
      render: (row) => {
        const g = row.guest_applicant;
        const name = g
          ? [g.last_name, g.first_name, g.middle_name].filter(Boolean).join(" ")
          : `Клиент #${row.client_applicant ?? "—"}`;
        return (
          <div className="flex flex-col">
            <span className="font-medium text-[var(--text-primary,#1a202c)]">
              {name}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {g?.phone ?? "—"} {g?.email ? `· ${g.email}` : ""}
            </span>
          </div>
        );
      },
    },
    {
      key: "type",
      header: "Категория",
      render: (row) => {
        const isMinor = Boolean(row.target_guest_child || row.target_client_child);
        return (
          <StatusBadge
            status={isMinor ? "open_set" : "draft"}
            showLeadingIcon={false}
            label={isMinor ? "Несовершеннолетний" : "Взрослый"}
          />
        );
      },
    },
    {
      key: "language",
      header: "Язык",
      render: (row) => {
        const lang = languages.data?.find((l) => l.id === row.target_language);
        return <span>{lang?.name ?? `#${row.target_language}`}</span>;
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
      header: "",
      align: "right",
      widthMode: "hug",
      render: (row) => (
        <Button
          variant="tertiary"
          size="sm"
          onClick={() => navigate(`/applications/${row.id}`)}
        >
          Открыть
        </Button>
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
          { id: "in_progress", label: "В работе" },
          { id: "approved", label: "Одобренные" },
          { id: "rejected", label: "Отказ" },
        ]}
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Поиск по ФИО, телефону, email или № заявки..."
        emptyText={appsQuery.isLoading ? "Загрузка заявок..." : "Заявок пока нет."}
        totalItems={filtered.length}
      />
    </section>
  );
}
