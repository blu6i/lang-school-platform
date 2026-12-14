import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  CalendarOff,
  Edit3,
  Eye,
  Plus,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  type AccountRecoveryRequest,
  AnchoredDropdown,
  approveAccountRecoveryRequest,
  archiveClient,
  Button,
  type ClientGroupMembership,
  type ClientLifecycleStatus,
  type ClientListItem,
  ConfirmDialog,
  ContactInfo,
  DataTable,
  type DataTableColumn,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FilterChip,
  getAccountRecoveryRequests,
  getClientGroups,
  getClientLifecycleBadge,
  getClients,
  IconButton,
  Input,
  MultiSelectFilterField,
  PersonShortName,
  PropertyItem,
  rejectAccountRecoveryRequest,
  RowActionsMenu,
  RowActionsTrigger,
  StatusBadge,
  TableFilterMenu,
} from "@lang-school/shared";
import { CreatePlannedAbsenceModal } from "../../components/ClientLearningModals";

/** Страница реестра клиентов с поиском, фильтрацией, просмотром контактов и групп. */
export function ClientsListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [page, setPage] = React.useState(1);
  const [viewMode, setViewMode] = React.useState<"clients" | "recovery">("clients");
  const [search, setSearch] = React.useState("");
  const [statusTab, setStatusTab] = React.useState<"all" | ClientLifecycleStatus>(
    "all",
  );
  const [archiveTarget, setArchiveTarget] = React.useState<ClientListItem | null>(
    null,
  );
  const [recoveryTarget, setRecoveryTarget] =
    React.useState<AccountRecoveryRequest | null>(null);
  const [recClientId, setRecClientId] = React.useState("");
  const [recEmail, setRecEmail] = React.useState("");
  const [recLastName, setRecLastName] = React.useState("");
  const [recFirstName, setRecFirstName] = React.useState("");
  const [recMiddleName, setRecMiddleName] = React.useState("");
  const [recPhone, setRecPhone] = React.useState("");
  const [recNote, setRecNote] = React.useState("");
  const [recError, setRecError] = React.useState<string | null>(null);

  // Filters
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [categoryFilters, setCategoryFilters] = React.useState<string[]>([]);
  const [groupFilters, setGroupFilters] = React.useState<string[]>([]);
  const [pdnFilters, setPdnFilters] = React.useState<string[]>([]);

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
  const [absenceTarget, setAbsenceTarget] = React.useState<{
    clientId: number;
    clientName: string;
  } | null>(null);

  const singleCategory =
    categoryFilters.length === 1
      ? (categoryFilters[0] as "adult" | "child")
      : undefined;
  const singleGroup =
    groupFilters.length === 1
      ? (groupFilters[0] as "true" | "false")
      : undefined;
  const singlePdn =
    pdnFilters.length === 1 ? (pdnFilters[0] as "true" | "false") : undefined;

  const clientsQuery = useQuery({
    queryKey: [
      "users",
      "clients",
      page,
      search,
      statusTab,
      categoryFilters,
      groupFilters,
      pdnFilters,
    ],
    queryFn: () =>
      getClients({
        page,
        search: search.trim() || undefined,
        lifecycle_status: statusTab === "all" ? undefined : statusTab,
        category: singleCategory,
        has_groups: singleGroup,
        pdn_confirmed: singlePdn,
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
      setArchiveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["users", "clients"] });
    },
  });

  const recoveryQuery = useQuery({
    queryKey: ["users", "recovery-requests"],
    queryFn: () => getAccountRecoveryRequests(),
  });

  const approveRecoveryMutation = useMutation({
    mutationFn: () => {
      if (!recoveryTarget) {
        throw new Error("Не выбрана заявка");
      }
      const parsedId = recClientId.trim() ? Number(recClientId.trim()) : null;
      return approveAccountRecoveryRequest(recoveryTarget.id, {
        client_id: parsedId && Number.isFinite(parsedId) ? parsedId : null,
        email: recEmail.trim(),
        last_name: recLastName.trim(),
        first_name: recFirstName.trim(),
        middle_name: recMiddleName.trim(),
        primary_phone: recPhone.trim() || null,
        review_note: recNote.trim(),
      });
    },
    onSuccess: () => {
      setRecoveryTarget(null);
      setRecError(null);
      void queryClient.invalidateQueries({ queryKey: ["users", "recovery-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["users", "clients"] });
    },
    onError: () => {
      setRecError("Не удалось восстановить профиль. Проверьте ID клиента, email и телефон.");
    },
  });

  const rejectRecoveryMutation = useMutation({
    mutationFn: (id: number) => rejectAccountRecoveryRequest(id, "Отклонено сотрудником CRM"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["users", "recovery-requests"] });
    },
  });

  const recoveryItems = recoveryQuery.data?.results ?? [];
  const pendingRecoveryCount = recoveryItems.filter((r) => r.status === "pending").length;

  const openRecoveryModal = (req: AccountRecoveryRequest) => {
    setRecoveryTarget(req);
    setRecClientId(req.matched_client_id ? String(req.matched_client_id) : "");
    setRecEmail(req.last_email || (req.contact.includes("@") ? req.contact : ""));
    setRecLastName(req.last_name);
    setRecFirstName(req.first_name);
    setRecMiddleName(req.middle_name);
    setRecPhone(req.last_phone || (!req.contact.includes("@") ? req.contact : ""));
    setRecNote("");
    setRecError(null);
  };

  const items = clientsQuery.data?.results ?? [];
  const totalCount = clientsQuery.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 20));

  const columns: DataTableColumn<ClientListItem>[] = [
    {
      key: "name",
      header: "Клиент",
      render: (row) => (
        <button
          type="button"
          onClick={() => navigate(`/clients/${row.id}`)}
          className="flex flex-col text-left cursor-pointer hover:underline"
        >
          <span className="font-medium text-[var(--text-primary,#1a202c)]">
            <PersonShortName user={row.user} fallback={row.user.email || "—"} />
          </span>
          <span className="text-[12px] text-[var(--text-muted,#718096)]">
            {row.category === "child" ? "Несовершеннолетний" : "Взрослый"}
            {row.age !== null ? ` · ${row.age} лет` : ""}
          </span>
        </button>
      ),
    },
    {
      key: "contacts",
      header: "Контакты",
      render: (row) => (
        <button
          type="button"
          onClick={() => setContactsClient(row)}
          className="cursor-pointer text-left hover:opacity-80"
        >
          <ContactInfo phone={row.user.primary_phone} email={row.user.email} />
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
            <span className="text-[var(--text-muted,#718096)]">
              Группа не назначена
            </span>
          )}
        </button>
      ),
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => {
        const badge = getClientLifecycleBadge(row.lifecycle_status);
        return <StatusBadge status={badge.status} label={badge.label} />;
      },
    },
    {
      key: "actions",
      header: "Действия",
      align: "right",
      widthMode: "hug",
      render: (row) => (
        <RowActionsTrigger
          aria-label="Действия с клиентом"
          active={actionsMenu?.client.id === row.id}
          onClick={(e) => {
            const anchorEl = e.currentTarget;
            setActionsMenu((prev) =>
              prev?.client.id === row.id ? null : { client: row, anchorEl },
            );
          }}
        />
      ),
    },
  ];

  const filterChips =
    categoryFilters.length > 0 ||
    groupFilters.length > 0 ||
    pdnFilters.length > 0 ? (
      <>
        {categoryFilters.map((v) => (
          <FilterChip
            key={`cat-${v}`}
            label="Возраст"
            value={v === "child" ? "Несовершеннолетние" : "Взрослые (18+)"}
            onRemove={() => {
              setCategoryFilters((prev) => prev.filter((item) => item !== v));
              setPage(1);
            }}
          />
        ))}
        {groupFilters.map((v) => (
          <FilterChip
            key={`grp-${v}`}
            label="Группа"
            value={v === "true" ? "Назначена" : "Не назначена"}
            onRemove={() => {
              setGroupFilters((prev) => prev.filter((item) => item !== v));
              setPage(1);
            }}
          />
        ))}
        {pdnFilters.map((v) => (
          <FilterChip
            key={`pdn-${v}`}
            label="Согласие ПДн"
            value={v === "true" ? "Подписано" : "Не подписано"}
            onRemove={() => {
              setPdnFilters((prev) => prev.filter((item) => item !== v));
              setPage(1);
            }}
          />
        ))}
      </>
    ) : undefined;

  return (
    <section className="relative space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-[var(--text-primary,#1a202c)]">
            Клиенты и представители
          </h1>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => navigate("/clients/new")}
          leadingIcon={<Plus className="size-4" />}
        >
          Создать клиента
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setViewMode("clients")}
          className={
            viewMode === "clients"
              ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-4 py-2 text-[13px] font-medium text-white"
              : "cursor-pointer rounded-[8px] border border-[#d9d5ca] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568] hover:text-[#1a202c]"
          }
        >
          Реестр клиентов
        </button>
        <button
          type="button"
          onClick={() => setViewMode("recovery")}
          className={
            viewMode === "recovery"
              ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-4 py-2 text-[13px] font-medium text-white"
              : "cursor-pointer rounded-[8px] border border-[#d9d5ca] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568] hover:text-[#1a202c]"
          }
        >
          Заявки на восстановление
          {pendingRecoveryCount > 0 ? ` (${pendingRecoveryCount})` : ""}
        </button>
      </div>

      {viewMode === "recovery" ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-white p-6">
          {recoveryQuery.isLoading ? (
            <p className="text-[14px] text-[var(--text-muted,#718096)]">
              Загрузка заявок на восстановление...
            </p>
          ) : recoveryItems.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted,#718096)]">
              Заявок на восстановление аккаунта пока нет.
            </p>
          ) : (
            <div className="space-y-3">
              {recoveryItems.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#1a202c]">
                        {[req.last_name, req.first_name, req.middle_name]
                          .filter(Boolean)
                          .join(" ")}
                      </span>
                      <StatusBadge
                        status={
                          req.status === "approved"
                            ? "active"
                            : req.status === "rejected"
                              ? "rejected"
                              : "in_progress"
                        }
                        label={
                          req.status === "approved"
                            ? "Восстановлен"
                            : req.status === "rejected"
                              ? "Отклонён"
                              : "Ожидает решения"
                        }
                      />
                      {req.matched_client_id && (
                        <span className="text-[12px] text-[#2d5a4c]">
                          Найден профиль #{req.matched_client_id}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-[#4a5568]">
                      Контакт для связи: <strong>{req.contact}</strong>
                      {req.last_email ? ` · Прошлая почта: ${req.last_email}` : ""}
                      {req.last_phone ? ` · Прошлый тел.: ${req.last_phone}` : ""}
                    </p>
                    {req.comment && (
                      <p className="text-[13px] text-[#718096]">
                        Комментарий: {req.comment}
                      </p>
                    )}
                  </div>

                  {req.status === "pending" && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={rejectRecoveryMutation.isPending}
                        onClick={() => rejectRecoveryMutation.mutate(req.id)}
                      >
                        Отклонить
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openRecoveryModal(req)}
                      >
                        Восстановить
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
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
              setCategoryFilters([]);
              setGroupFilters([]);
              setPdnFilters([]);
              setPage(1);
            }}
            onApply={() => setFilterOpen(false)}
          >
            <MultiSelectFilterField
              label="Возраст"
              placeholder="Все"
              selectAllLabel="Выбрать все"
              selectedValues={categoryFilters}
              onChange={(vals) => {
                setCategoryFilters(vals);
                setPage(1);
              }}
              options={[
                { value: "adult", label: "Взрослые (18+)" },
                { value: "child", label: "Несовершеннолетние" },
              ]}
            />
            <MultiSelectFilterField
              label="Группа"
              placeholder="Все"
              selectAllLabel="Выбрать все"
              selectedValues={groupFilters}
              onChange={(vals) => {
                setGroupFilters(vals);
                setPage(1);
              }}
              options={[
                { value: "true", label: "Назначена" },
                { value: "false", label: "Не назначена" },
              ]}
            />
            <MultiSelectFilterField
              label="Согласие ПДн"
              placeholder="Все"
              selectAllLabel="Выбрать все"
              selectedValues={pdnFilters}
              onChange={(vals) => {
                setPdnFilters(vals);
                setPage(1);
              }}
              options={[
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
                label: "Открыть запись",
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
                disabled: actionsMenu.client.lifecycle_status === "archived",
                onClick: () => {
                  const id = actionsMenu.client.id;
                  setActionsMenu(null);
                  navigate(`/clients/${id}?edit=1`);
                },
              },
              {
                id: "absence",
                label: "Оформить пропуск",
                icon: <CalendarOff className="size-4" />,
                disabled: actionsMenu.client.lifecycle_status === "archived",
                onClick: () => {
                  const client = actionsMenu.client;
                  const clientName =
                    [
                      client.user.last_name,
                      client.user.first_name,
                      client.user.middle_name,
                    ]
                      .filter(Boolean)
                      .join(" ") || (client.user.email ?? "");
                  setAbsenceTarget({ clientId: client.id, clientName });
                  setActionsMenu(null);
                },
              },
              {
                id: "archive",
                label: "Архивировать",
                icon: <Archive className="size-4" />,
                variant: "danger",
                disabled: actionsMenu.client.lifecycle_status === "archived",
                onClick: () => {
                  setArchiveTarget(actionsMenu.client);
                  setActionsMenu(null);
                },
              },
            ]}
          />
        )}
      </AnchoredDropdown>
        </>
      )}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null);
        }}
        title="Архивировать клиента?"
        description="При переводе клиента в архив все его активные документы (договор об обучении, согласие на обработку ПДн, согласие на рассылку и публикацию ФИО в сертификатах) будут автоматически отозваны, а персональные данные обезличены."
        warningTitle="Обезличивание и восстановление"
        warningDescription="Доступ к личному кабинету будет заблокирован. Обезличенные данные хранятся 180 дней (восстановление возможно через заявку), после чего уничтожаются безвозвратно."
        confirmLabel="Архивировать и отозвать документы"
        confirmVariant="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => {
          if (archiveTarget) {
            archiveMutation.mutate(archiveTarget.id);
          }
        }}
      />

      <Dialog
        open={Boolean(recoveryTarget)}
        onOpenChange={(open) => {
          if (!open) setRecoveryTarget(null);
        }}
      >
        <DialogContent className="max-w-lg rounded-[16px] bg-white p-6">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-bold text-[#1a202c]">
              Восстановление клиента
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input
              label="ID профиля клиента"
              value={recClientId}
              onChange={(e) => setRecClientId(e.target.value)}
              placeholder="Автоматически по email или укажите ID"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Фамилия"
                value={recLastName}
                onChange={(e) => setRecLastName(e.target.value)}
              />
              <Input
                label="Имя"
                value={recFirstName}
                onChange={(e) => setRecFirstName(e.target.value)}
              />
              <Input
                label="Отчество"
                value={recMiddleName}
                onChange={(e) => setRecMiddleName(e.target.value)}
              />
            </div>
            <Input
              label="Email для входа"
              fieldType="email"
              value={recEmail}
              onChange={(e) => setRecEmail(e.target.value)}
            />
            <Input
              label="Телефон"
              value={recPhone}
              onChange={(e) => setRecPhone(e.target.value)}
              placeholder="+79991234567"
            />
            <Input
              label="Комментарий сотрудника"
              value={recNote}
              onChange={(e) => setRecNote(e.target.value)}
            />
            {recError && (
              <p className="text-[13px] text-[#c0392b]">{recError}</p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRecoveryTarget(null)}
            >
              Отмена
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={approveRecoveryMutation.isPending}
              onClick={() => approveRecoveryMutation.mutate()}
            >
              Восстановить аккаунт
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CreatePlannedAbsenceModal
        open={Boolean(absenceTarget)}
        onOpenChange={(open) => {
          if (!open) setAbsenceTarget(null);
        }}
        clientId={absenceTarget?.clientId ?? 0}
        clientName={absenceTarget?.clientName ?? ""}
      />
    </section>
  );
}
