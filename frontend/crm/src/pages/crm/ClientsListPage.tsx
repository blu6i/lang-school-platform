import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Edit3,
  Eye,
  MoreHorizontal,
  Plus,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  AnchoredDropdown,
  archiveClient,
  Button,
  type ClientGroupMembership,
  type ClientLifecycleStatus,
  type ClientListItem,
  DataTable,
  type DataTableColumn,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  FilterChip,
  getClientGroups,
  getClients,
  IconButton,
  Input,
  PropertyItem,
  RowActionsMenu,
  StatusBadge,
  TableFilterMenu,
} from "@lang-school/shared";

export function ClientsListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [statusTab, setStatusTab] = React.useState<"all" | ClientLifecycleStatus>(
    "all",
  );

  // Filters
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [categoryFilter, setCategoryFilter] = React.useState<
    "" | "adult" | "child"
  >("");
  const [groupFilter, setGroupFilter] = React.useState<"" | "true" | "false">(
    "",
  );
  const [pdnFilter, setPdnFilter] = React.useState<"" | "true" | "false">("");

  // Modals (202:3582)
  const [contactsClient, setContactsClient] =
    React.useState<ClientListItem | null>(null);
  const [groupsClient, setGroupsClient] = React.useState<ClientListItem | null>(
    null,
  );
  const [actionsMenu, setActionsMenu] = React.useState<{
    client: ClientListItem;
    anchorEl: HTMLElement;
  } | null>(null);

  const clientsQuery = useQuery({
    queryKey: [
      "users",
      "clients",
      page,
      search,
      statusTab,
      categoryFilter,
      groupFilter,
      pdnFilter,
    ],
    queryFn: () =>
      getClients({
        page,
        search: search.trim() || undefined,
        lifecycle_status: statusTab === "all" ? undefined : statusTab,
        category: categoryFilter || undefined,
        has_groups: groupFilter || undefined,
        pdn_confirmed: pdnFilter || undefined,
      }),
  });

  const clientGroupsQuery = useQuery({
    queryKey: ["users", "client-groups", groupsClient?.id],
    queryFn: () => getClientGroups(groupsClient!.id),
    enabled: Boolean(groupsClient),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: number) => archiveClient(id),
    onSuccess: () => {
      setActionsMenu(null);
      void queryClient.invalidateQueries({ queryKey: ["users", "clients"] });
    },
  });

  const items = clientsQuery.data?.results ?? [];
  const totalCount = clientsQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 20));

  const columns: DataTableColumn<ClientListItem>[] = [
    {
      key: "name",
      header: "Клиент",
      render: (row) => {
        const fullName =
          [row.user.last_name, row.user.first_name, row.user.middle_name]
            .filter(Boolean)
            .join(" ") || row.user.email;
        return (
          <button
            type="button"
            onClick={() => navigate(`/clients/${row.id}`)}
            className="flex flex-col text-left cursor-pointer hover:underline"
          >
            <span className="font-medium text-[var(--text-primary,#1a202c)]">
              {fullName}
            </span>
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              {row.category === "child" ? "Несовершеннолетний" : "Взрослый"}
              {row.age !== null ? ` · ${row.age} лет` : ""}
            </span>
          </button>
        );
      },
    },
    {
      key: "contacts",
      header: "Контакты",
      render: (row) => (
        <button
          type="button"
          onClick={() => setContactsClient(row)}
          className="flex flex-col text-left cursor-pointer hover:text-[var(--brand-primary,#2d5a4c)]"
        >
          <span className="text-[13px] font-medium">
            {row.user.primary_phone || "Телефон не указан"}
          </span>
          <span className="text-[12px] text-[var(--text-muted,#718096)]">
            {row.user.email || "—"}
          </span>
        </button>
      ),
    },
    {
      key: "groups",
      header: "Группы",
      render: (row) => (
        <button
          type="button"
          onClick={() => setGroupsClient(row)}
          className="cursor-pointer"
        >
          {row.groups_count > 0 ? (
            <StatusBadge
              status="open_set"
              showLeadingIcon={false}
              label={`${row.groups_count} групп(ы)`}
            />
          ) : (
            <span className="text-[13px] text-[var(--text-muted,#718096)]">
              Группа не назначена
            </span>
          )}
        </button>
      ),
    },
    {
      key: "pdn",
      header: "Согласие ПДн",
      render: (row) => (
        <StatusBadge
          status={row.pdn_confirmed ? "active" : "in_progress"}
          label={row.pdn_confirmed ? "Подписано" : "Ожидает"}
        />
      ),
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => (
        <StatusBadge
          status={row.lifecycle_status === "active" ? "active" : "archived"}
          label={row.lifecycle_status === "active" ? "Активный" : "В архиве"}
        />
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      widthMode: "hug",
      render: (row) => (
        <IconButton
          variant="ghost"
          size="sm"
          aria-label="Действия с клиентом"
          onClick={(e) => {
            const anchorEl = e.currentTarget;
            setActionsMenu((prev) =>
              prev?.client.id === row.id ? null : { client: row, anchorEl },
            );
          }}
          icon={<MoreHorizontal className="size-4" />}
        />
      ),
    },
  ];

  const filterChips = (
    <>
      <FilterChip
        label="Возраст"
        value={
          categoryFilter === "child"
            ? "Несовершеннолетние"
            : categoryFilter === "adult"
              ? "Взрослые (18+)"
              : "Все"
        }
        onRemove={
          categoryFilter
            ? () => {
                setCategoryFilter("");
                setPage(1);
              }
            : undefined
        }
      />
      <FilterChip
        label="Группа"
        value={
          groupFilter === "true"
            ? "Назначена"
            : groupFilter === "false"
              ? "Не назначена"
              : "Все"
        }
        onRemove={
          groupFilter
            ? () => {
                setGroupFilter("");
                setPage(1);
              }
            : undefined
        }
      />
      <FilterChip
        label="Согласие ПДн"
        value={
          pdnFilter === "true"
            ? "Подписано"
            : pdnFilter === "false"
              ? "Не подписано"
              : "Все"
        }
        onRemove={
          pdnFilter
            ? () => {
                setPdnFilter("");
                setPage(1);
              }
            : undefined
        }
      />
    </>
  );

  return (
    <section className="relative space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
            Клиенты и представители
          </h2>
          <p className="text-sm text-[var(--text-secondary,#4a5568)]">
            Реестр учеников и законных представителей школы.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => navigate("/clients/new")}
          leadingIcon={<Plus className="size-4" />}
        >
          Добавить клиента
        </Button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все" },
          { id: "active", label: "Активные" },
          { id: "archived", label: "В архиве" },
        ]}
        activeTabId={statusTab}
        onTabChange={(id) => {
          setStatusTab(id as "all" | ClientLifecycleStatus);
          setPage(1);
        }}
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Поиск по ФИО, телефону или email..."
        onFilterClick={() => setFilterOpen((prev) => !prev)}
        filterOpen={filterOpen}
        onFilterClose={() => setFilterOpen(false)}
        filterMenu={
          <TableFilterMenu
            onClose={() => setFilterOpen(false)}
            onReset={() => {
              setCategoryFilter("");
              setGroupFilter("");
              setPdnFilter("");
              setPage(1);
            }}
            onApply={() => setFilterOpen(false)}
          >
            <Input
              label="Возраст"
              fieldType="select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as "" | "adult" | "child");
                setPage(1);
              }}
              options={[
                { value: "", label: "Все" },
                { value: "adult", label: "Взрослые (18+)" },
                { value: "child", label: "Несовершеннолетние" },
              ]}
            />
            <Input
              label="Группа"
              fieldType="select"
              value={groupFilter}
              onChange={(e) => {
                setGroupFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              options={[
                { value: "", label: "Все" },
                { value: "true", label: "Назначена" },
                { value: "false", label: "Не назначена" },
              ]}
            />
            <Input
              label="Согласие ПДн"
              fieldType="select"
              value={pdnFilter}
              onChange={(e) => {
                setPdnFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              options={[
                { value: "", label: "Все" },
                { value: "true", label: "Подписано" },
                { value: "false", label: "Не подписано" },
              ]}
            />
          </TableFilterMenu>
        }
        filterChips={filterChips}
        page={page}
        totalPages={totalPages}
        totalItems={totalCount}
        onPageChange={setPage}
        emptyText={
          clientsQuery.isLoading ? "Загрузка клиентов..." : "Клиенты не найдены."
        }
      />

      {/* Modal / Контакты клиента (202:3586) */}
      <Dialog
        open={Boolean(contactsClient)}
        onOpenChange={(open) => {
          if (!open) setContactsClient(null);
        }}
      >
        <DialogContent className="max-w-[440px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-[16px] font-semibold">
              Контакты:{" "}
              {contactsClient
                ? [
                    contactsClient.user.last_name,
                    contactsClient.user.first_name,
                  ]
                    .filter(Boolean)
                    .join(" ")
                : ""}
            </DialogTitle>
            <IconButton
              variant="ghost"
              size="sm"
              onClick={() => setContactsClient(null)}
              icon={<X className="size-4" />}
            />
          </DialogHeader>
          {contactsClient && (
            <div className="flex flex-col gap-2.5 pt-2">
              <PropertyItem
                label="Основной телефон"
                className="w-full justify-between"
              >
                <span className="text-[13px] font-medium">
                  {contactsClient.user.primary_phone || "—"}
                </span>
              </PropertyItem>
              <PropertyItem
                label="Электронная почта"
                className="w-full justify-between"
              >
                <span className="text-[13px] font-medium">
                  {contactsClient.user.email || "—"}
                </span>
              </PropertyItem>
              {contactsClient.contacts.map((c) => (
                <PropertyItem
                  key={c.id}
                  label={c.contact_type_name}
                  className="w-full justify-between"
                >
                  <span className="text-[13px] font-medium">{c.value}</span>
                </PropertyItem>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal / Группы клиента (202:3607) */}
      <Dialog
        open={Boolean(groupsClient)}
        onOpenChange={(open) => {
          if (!open) setGroupsClient(null);
        }}
      >
        <DialogContent className="max-w-[460px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-[16px] font-semibold">
              Группы:{" "}
              {groupsClient
                ? [groupsClient.user.last_name, groupsClient.user.first_name]
                    .filter(Boolean)
                    .join(" ")
                : ""}
            </DialogTitle>
            <IconButton
              variant="ghost"
              size="sm"
              onClick={() => setGroupsClient(null)}
              icon={<X className="size-4" />}
            />
          </DialogHeader>
          <div className="flex flex-col gap-2.5 pt-2">
            {clientGroupsQuery.isLoading ? (
              <p className="py-4 text-center text-[13px] text-[var(--text-muted,#718096)]">
                Загрузка групп...
              </p>
            ) : (clientGroupsQuery.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-[13px] text-[var(--text-muted,#718096)]">
                Клиент пока не зачислен в учебные группы.
              </p>
            ) : (
              (clientGroupsQuery.data ?? []).map(
                (gm: ClientGroupMembership) => (
                  <div
                    key={gm.id}
                    className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-3.5"
                  >
                    <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                      {gm.group_name}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary,#4a5568)]">
                      {gm.schedule_summary || "Расписание не задано"}
                    </p>
                  </div>
                ),
              )
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Menu / Действия с клиентом (202:3622) */}
      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <RowActionsMenu
            title="Действия с клиентом"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "open",
                label: "Открыть профиль",
                icon: <Eye className="size-4" />,
                onClick: () => {
                  const id = actionsMenu.client.id;
                  setActionsMenu(null);
                  navigate(`/clients/${id}`);
                },
              },
              {
                id: "edit",
                label: "Редактировать данные",
                icon: <Edit3 className="size-4" />,
                onClick: () => {
                  const id = actionsMenu.client.id;
                  setActionsMenu(null);
                  navigate(`/clients/${id}?edit=1`);
                },
              },
              {
                id: "archive",
                label: "Архивировать",
                icon: <Archive className="size-4" />,
                variant: "danger",
                disabled: actionsMenu.client.lifecycle_status === "archived",
                onClick: () => archiveMutation.mutate(actionsMenu.client.id),
              },
            ]}
          />
        )}
      </AnchoredDropdown>
    </section>
  );
}
