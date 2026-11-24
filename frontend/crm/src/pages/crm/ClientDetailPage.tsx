import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, Award, BookOpen, CheckCircle2, Edit3 } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import {
  archiveClient,
  Button,
  type ClientContract,
  cn,
  confirmClientConsent,
  type ContractType,
  formatUserFullName,
  getClientById,
  getClientContracts,
  InDevelopmentStub,
  Input,
  PropertyItem,
  revokeClientConsent,
  StatusBadge,
  updateClient,
} from "@lang-school/shared";

const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  pdn: "Согласие на ПДн",
  education: "Об образовании",
  marketing: "Согласие на рекламу",
};

const SIGN_METHOD_LABELS: Record<string, string> = {
  sms_code: "ПЭП (63-ФЗ)",
  paper: "Бумажный носитель",
  checkbox: "Чекбокс",
};

function formatDateTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(dt)
    .replace(",", "");
}

function formatDateOnly(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
}

type ClientTab = "general" | "education" | "certificates";

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const clientId = Number(id);
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = React.useState<ClientTab>("general");
  const [isEditing, setIsEditing] = React.useState(
    searchParams.get("edit") === "1",
  );

  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const clientQuery = useQuery({
    queryKey: ["users", "client", clientId],
    queryFn: () => getClientById(clientId),
    enabled: Number.isFinite(clientId) && clientId > 0,
  });

  React.useEffect(() => {
    if (clientQuery.data) {
      const u = clientQuery.data.user;
      setLastName(u.last_name ?? "");
      setFirstName(u.first_name ?? "");
      setMiddleName(u.middle_name ?? "");
      setPhone(u.primary_phone ?? "");
      setEmail(u.email ?? "");
      setNotes(clientQuery.data.notes ?? "");
    }
  }, [clientQuery.data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      updateClient(clientId, {
        last_name: lastName.trim(),
        first_name: firstName.trim(),
        middle_name: middleName.trim(),
        primary_phone: phone.trim() || null,
        email: email.trim() || null,
        notes,
      }),
    onSuccess: () => {
      setIsEditing(false);
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
    },
  });

  const contractsQuery = useQuery({
    queryKey: ["users", "client-contracts", clientId],
    queryFn: () => getClientContracts(clientId),
    enabled: Number.isFinite(clientId) && clientId > 0,
  });

  const confirmConsentMutation = useMutation({
    mutationFn: (contractType: ContractType) =>
      confirmClientConsent(clientId, {
        contract_type: contractType,
        sign_method: "paper",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "client-contracts", clientId],
      });
    },
  });

  const revokeConsentMutation = useMutation({
    mutationFn: (contractType: ContractType) =>
      revokeClientConsent(clientId, {
        contract_type: contractType,
        sign_method: "paper",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "client-contracts", clientId],
      });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveClient(clientId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
    },
  });

  if (clientQuery.isLoading) {
    return (
      <p className="text-[14px] text-[var(--text-muted,#718096)]">
        Загрузка личного дела...
      </p>
    );
  }

  const client = clientQuery.data;
  if (!client) {
    return (
      <div className="space-y-3">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          <ArrowLeft className="size-4" />К списку клиентов
        </Link>
        <p className="text-[14px] text-[var(--status-canceled-fg,#c0392b)]">
          Клиент не найден.
        </p>
      </div>
    );
  }

  const fullName = formatUserFullName(client.user);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      {/* Header (209:3629) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/clients"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]"
          >
            <ArrowLeft className="size-4" />
            Клиенты и представители / Личное дело
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {!isEditing && activeTab === "general" && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => setIsEditing(true)}
              leadingIcon={<Edit3 className="size-4" />}
            >
              Редактировать
            </Button>
          )}
          <Button
            variant="tertiary"
            size="md"
            disabled={client.lifecycle_status === "archived"}
            loading={archiveMutation.isPending}
            onClick={() => archiveMutation.mutate()}
            leadingIcon={<Archive className="size-4" />}
          >
            Архивировать
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[24px] font-bold text-[var(--text-primary,#1a202c)]">
          {fullName}
        </h1>
        <StatusBadge
          status={client.lifecycle_status === "active" ? "active" : "archived"}
          label={client.lifecycle_status === "active" ? "Активный" : "В архиве"}
        />
        <StatusBadge
          status={client.category === "child" ? "open_set" : "draft"}
          showLeadingIcon={false}
          label={
            client.category === "child" ? "Несовершеннолетний" : "Взрослый"
          }
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "general", label: "Общие сведения и ПДн" },
            { id: "education", label: "Обучение" },
            { id: "certificates", label: "Сертификаты" },
          ] as { id: ClientTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-[8px] border px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer",
              activeTab === tab.id
                ? "border-[var(--brand-primary,#2d5a4c)] bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]"
                : "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)]",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Общие сведения (209:3629) */}
      {activeTab === "general" && (
        <div className="space-y-5">
          <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Персональные и контактные данные
              </h2>
              {client.age !== null && (
                <span className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                  Возраст: {client.age} лет
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Фамилия"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                locked={!isEditing}
                readOnly={!isEditing}
              />
              <Input
                label="Имя"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                locked={!isEditing}
                readOnly={!isEditing}
              />
              <Input
                label="Отчество"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                locked={!isEditing}
                readOnly={!isEditing}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Дата рождения"
                value={client.user.birth_date ?? "Не указана"}
                locked
                readOnly
              />
              <Input
                label="Основной телефон"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                locked={!isEditing}
                readOnly={!isEditing}
              />
              <Input
                label="Электронная почта"
                fieldType="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                locked={!isEditing}
                readOnly={!isEditing}
              />
            </div>

            {isEditing && (
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                >
                  Отмена
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={updateMutation.isPending}
                  onClick={() => updateMutation.mutate()}
                >
                  Сохранить изменения
                </Button>
              </div>
            )}
          </div>

          {/* Законный представитель и семья */}
          {(client.parents.length > 0 || client.children.length > 0) && (
            <div className="space-y-3 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Законный представитель и семья
              </h2>
              <div className="flex flex-col gap-2.5">
                {client.parents.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                        {rel.parent_name} ({rel.relation_type_name})
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary,#4a5568)]">
                        {rel.parent_phone}
                      </p>
                    </div>
                    <Link
                      to={`/clients/${rel.parent_client}`}
                      className="text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
                    >
                      Профиль представителя
                    </Link>
                  </div>
                ))}
                {client.children.map((rel) => (
                  <div
                    key={rel.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3"
                  >
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                        {rel.child_name}
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary,#4a5568)]">
                        Ребёнок ({rel.relation_type_name})
                      </p>
                    </div>
                    <Link
                      to={`/clients/${rel.child_client}`}
                      className="text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
                    >
                      Профиль ребёнка
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Юридический статус и аудит согласий (152-ФЗ, 63-ФЗ) */}
          <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Юридический статус и аудит согласий (152-ФЗ, 63-ФЗ)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {!client.pdn_confirmed ? (
                  <Button
                    variant="success"
                    size="sm"
                    loading={confirmConsentMutation.isPending}
                    onClick={() => confirmConsentMutation.mutate("pdn")}
                    leadingIcon={<CheckCircle2 className="size-4" />}
                  >
                    Подтвердить ПДн
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={revokeConsentMutation.isPending}
                    onClick={() => revokeConsentMutation.mutate("pdn")}
                  >
                    Отозвать ПДн
                  </Button>
                )}
                {!(contractsQuery.data ?? []).some(
                  (c) => c.contract_type === "marketing" && c.status === "active",
                ) ? (
                  <Button
                    variant="tertiary"
                    size="sm"
                    loading={confirmConsentMutation.isPending}
                    onClick={() => confirmConsentMutation.mutate("marketing")}
                  >
                    Подтвердить рекламу
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revokeConsentMutation.isPending}
                    onClick={() => revokeConsentMutation.mutate("marketing")}
                  >
                    Отозвать рекламу
                  </Button>
                )}
              </div>
            </div>

            {contractsQuery.isLoading ? (
              <p className="text-[13px] text-[var(--text-muted,#718096)]">
                Загрузка договоров и согласий...
              </p>
            ) : contractsQuery.isError ? (
              <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
                Не удалось загрузить список договоров и согласий.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-[14px] md:grid-cols-3">
                {(["education", "pdn", "marketing"] as const).map(
                  (contractType) => {
                    const contractsOfType = (contractsQuery.data ?? []).filter(
                      (c) => c.contract_type === contractType,
                    );
                    const contract: ClientContract | undefined =
                      contractsOfType.find((c) => c.status === "active") ??
                      contractsOfType[0];
                    const audit = contract?.latest_audit ?? null;
                    const isSigned = Boolean(contract && audit);
                    const isActive = contract?.status === "active";

                    const versionDate =
                      audit?.document_effective_from ??
                      audit?.performed_at ??
                      contract?.valid_from ??
                      "";
                    const signMethodLabel = audit
                      ? SIGN_METHOD_LABELS[audit.sign_method] ??
                        audit.sign_method
                      : "—";
                    const isPaper = audit?.sign_method === "paper";
                    const caseNumber =
                      contract?.client_case_number ?? client.case_number ?? "—";

                    return (
                      <div
                        key={contractType}
                        className="flex flex-col gap-[12px] rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-[16px] py-[14px]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-col gap-[2px]">
                            <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                              {CONTRACT_TYPE_LABELS[contractType]}
                            </p>
                            <p className="text-[12px] font-medium text-[var(--text-muted,#718096)]">
                              {contract?.contract_number ?? "—"}
                            </p>
                          </div>
                          <StatusBadge
                            status={
                              !isSigned
                                ? "no_background"
                                : isActive
                                  ? "no_background"
                                  : "archived"
                            }
                            showLeadingIcon={isSigned}
                            label={
                              !isSigned
                                ? "Не подписано"
                                : isActive
                                  ? "Действует"
                                  : "Расторгнут"
                            }
                            className={
                              !isSigned
                                ? "text-[var(--text-muted,#718096)]"
                                : isActive
                                  ? "text-[var(--brand-primary,#2d5a4c)]"
                                  : undefined
                            }
                          />
                        </div>

                        <div className="h-px w-full bg-[var(--border-subtle,#ebe8df)]" />

                        {!isSigned || !audit ? (
                          <div className="flex flex-col gap-[6px] text-[12px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary,#4a5568)]">
                                Способ
                              </span>
                              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                —
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary,#4a5568)]">
                                Дата и время
                              </span>
                              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                —
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary,#4a5568)]">
                                Версия оферты
                              </span>
                              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                —
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary,#4a5568)]">
                                SMS-валидация
                              </span>
                              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                —
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-[6px] text-[12px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary,#4a5568)]">
                                Способ
                              </span>
                              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                {signMethodLabel}
                              </span>
                            </div>

                            {isPaper ? (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--text-secondary,#4a5568)]">
                                    Дата подписания
                                  </span>
                                  <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                    {formatDateOnly(audit.performed_at)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--text-secondary,#4a5568)]">
                                    Номер дела
                                  </span>
                                  <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                    {caseNumber}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--text-secondary,#4a5568)]">
                                    Дата и время
                                  </span>
                                  <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                    {formatDateTimeShort(audit.performed_at)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[var(--text-secondary,#4a5568)]">
                                    Версия оферты
                                  </span>
                                  <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                    {audit.document_version} от{" "}
                                    {formatDateOnly(versionDate)}
                                  </span>
                                </div>
                                {audit.sign_identifier && (
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[var(--text-secondary,#4a5568)]">
                                      {audit.sign_method === "sms_code"
                                        ? "SMS-валидация"
                                        : "Идентификатор"}
                                    </span>
                                    <span className="font-medium text-[var(--text-primary,#1a202c)]">
                                      {audit.sign_identifier}
                                    </span>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Обучение (209:3969) */}
      {activeTab === "education" && (
        // TODO: реализовать вывод групп у пользователя и успеваемость в них
        <InDevelopmentStub
          title="Обучение и успеваемость"
          description="Здесь будут отображаться учебные группы клиента, расписание занятий и журнал успеваемости."
          icon={<BookOpen className="size-7" />}
        />
      )}

      {/* Tab 3: Сертификаты (209:4181) */}
      {activeTab === "certificates" && (
        // TODO: реализовать вывод сертификатов пользователя
        <InDevelopmentStub
          title="Сертификаты об обучении"
          description="Здесь будут отображаться выданные сертификаты клиента с возможностью предпросмотра и скачивания PDF."
          icon={<Award className="size-7" />}
        />
      )}
    </div>
  );
}
