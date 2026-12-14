import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  Award,
  Calendar,
  Edit3,
  Mail,
  Phone,
  X,
} from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ClientCertificatesTab } from "../../components/ClientCertificatesTab";
import { ClientLearningTab } from "../../components/ClientLearningTab";

import {
  archiveClient,
  ArchiveButton,
  Button,
  type ClientContract,
  cn,
  confirmClientConsent,
  ConfirmDialog,
  type ContractType,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EditEntityButton,
  formatUserFullName,
  formatPhoneDisplay,
  getClientById,
  getClientContracts,
  getClientLifecycleBadge,
  IconButton,
  Input,
  normalizePhone,
  PropertyItem,
  revokeClientConsent,
  StatusBadge,
  updateClient,
  useToast,
} from "@lang-school/shared";

const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  pdn: "Согласие на ПДн",
  education: "Об образовании",
  marketing: "Согласие на рекламу",
  certificate_publication: "Публикация ФИО в сертификатах",
};

const SIGN_METHOD_LABELS: Record<string, string> = {
  sms_code: "ПЭП (63-ФЗ)",
  paper: "Бумажный носитель",
  checkbox: "Чекбокс",
};

/**
 * Форматирует ISO-дату и время в короткий русскоязычный формат по московскому времени.
 *
 * @param iso Дата и время в формате ISO.
 */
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

/**
 * Форматирует ISO-дату без времени в русскоязычный формат по московскому времени.
 *
 * @param iso Дата в формате ISO.
 */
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

/**
 * Преобразует дату в формате ДД.ММ.ГГГГ или YYYY-MM-DD в ISO-метку времени (полдень UTC).
 *
 * @param raw Исходная строка с датой.
 */
function toIsoDateTimeFromRu(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T12:00:00Z`;
  }
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(trimmed);
  if (!match) return null;
  const [, d, m, y] = match;
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  if (
    dt.getFullYear() !== Number(y) ||
    dt.getMonth() !== Number(m) - 1 ||
    dt.getDate() !== Number(d)
  ) {
    return null;
  }
  return `${y}-${m}-${d}T12:00:00Z`;
}

/**
 * Форматирует количество контактов с корректным склонением существительного.
 *
 * @param count Количество контактов.
 */
function formatContactsCountLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} контакт`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} контакта`;
  }
  return `${count} контактов`;
}

type ClientTab = "general" | "education" | "certificates";

/** Страница карточки клиента с общей информацией, обучением и документами. */
export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const clientId = Number(id);
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const rawTab = searchParams.get("tab");
  const initialTab: ClientTab =
    rawTab === "education" || rawTab === "certificates" ? rawTab : "general";
  const rawGroupId = searchParams.get("groupId");
  const initialGroupId =
    rawGroupId && /^\d+$/.test(rawGroupId) ? Number(rawGroupId) : undefined;

  const [activeTab, setActiveTab] = React.useState<ClientTab>(initialTab);
  React.useEffect(() => {
    if (rawTab === "education" || rawTab === "certificates" || rawTab === "general") {
      setActiveTab(rawTab);
    }
  }, [rawTab]);
  const [isEditing, setIsEditing] = React.useState(
    searchParams.get("edit") === "1",
  );

  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [phoneError, setPhoneError] = React.useState<string | null>(null);
  const [email, setEmail] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [archiveConfirmOpen, setArchiveConfirmOpen] = React.useState(false);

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
    mutationFn: (normalizedPhone: string | null) =>
      updateClient(clientId, {
        last_name: lastName.trim(),
        first_name: firstName.trim(),
        middle_name: middleName.trim(),
        primary_phone: normalizedPhone,
        email: email.trim() || null,
        notes,
      }),
    onSuccess: () => {
      setIsEditing(false);
      setPhoneError(null);
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
    },
  });

  const handleSaveClient = () => {
    const hasPhoneDigits = phone.replace(/\D/g, "").length > 0;
    const normalizedPhone = normalizePhone(phone);
    if (hasPhoneDigits && !normalizedPhone) {
      setPhoneError("Введите корректный номер телефона");
      return;
    }
    setPhoneError(null);
    updateMutation.mutate(normalizedPhone);
  };

  const contractsQuery = useQuery({
    queryKey: ["users", "client-contracts", clientId],
    queryFn: () => getClientContracts(clientId),
    enabled: Number.isFinite(clientId) && clientId > 0,
  });

  const toast = useToast();
  const [paperModalType, setPaperModalType] =
    React.useState<ContractType | null>(null);
  const [paperSignedDate, setPaperSignedDate] = React.useState("");
  const [paperModalError, setPaperModalError] = React.useState<string | null>(
    null,
  );

  const confirmConsentMutation = useMutation({
    mutationFn: (payload: {
      contractType: ContractType;
      performedAt: string;
      signerClientId?: number | null;
    }) =>
      confirmClientConsent(clientId, {
        contract_type: payload.contractType,
        sign_method: "paper",
        performed_at: payload.performedAt,
        signer_client_id: payload.signerClientId ?? undefined,
      }),
    onSuccess: () => {
      setPaperModalType(null);
      setPaperSignedDate("");
      setPaperModalError(null);
      toast.success("Реквизиты бумажного документа сохранены.");
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "client-contracts", clientId],
      });
    },
    onError: () => {
      setPaperModalError("Не удалось сохранить реквизиты документа.");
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
      setArchiveConfirmOpen(false);
      void queryClient.invalidateQueries({
        queryKey: ["users", "client", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "client-contracts", clientId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["users", "clients"],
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
    <div className="flex flex-col gap-5">
      {/* Header (209:3629) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[24px] font-bold text-[var(--text-primary,#1a202c)]">
            {fullName}
          </h1>
          {(() => {
            const badge = getClientLifecycleBadge(client.lifecycle_status);
            return <StatusBadge status={badge.status} label={badge.label} />;
          })()}
          <StatusBadge
            status={client.category === "child" ? "open_set" : "draft"}
            showLeadingIcon={false}
            label={
              client.category === "child" ? "Несовершеннолетний" : "Взрослый"
            }
          />
        </div>

        <div className="flex items-center gap-2">
          <ArchiveButton
            disabled={client.lifecycle_status === "archived"}
            loading={archiveMutation.isPending}
            onClick={() => setArchiveConfirmOpen(true)}
          />
        </div>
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
          {/* 1. Персональные и контактные данные (209:3796) */}
          <div className="space-y-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold leading-[22px] text-[var(--text-primary,#1a202c)]">
                Персональные и контактные данные
              </h2>
              {!isEditing && (
                <EditEntityButton
                  disabled={client.lifecycle_status === "archived"}
                  onClick={() => setIsEditing(true)}
                />
              )}
            </div>

            {isEditing ? (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Input
                    label="Фамилия"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                  <Input
                    label="Имя"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                  <Input
                    label="Отчество"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Input
                    label="Дата рождения"
                    value={
                      client.user.birth_date
                        ? formatDateOnly(client.user.birth_date)
                        : "Не указана"
                    }
                    locked
                    readOnly
                  />
                  <Input
                    label="Основной телефон"
                    fieldType="phone"
                    value={phone}
                    error={phoneError ?? undefined}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (phoneError) setPhoneError(null);
                    }}
                  />
                  <Input
                    label="Электронная почта"
                    fieldType="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsEditing(false);
                      setPhoneError(null);
                    }}
                  >
                    Отмена
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={updateMutation.isPending}
                    onClick={handleSaveClient}
                  >
                    Сохранить изменения
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Фамилия
                    </span>
                    <span className="text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      {client.user.last_name || "—"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Имя
                    </span>
                    <span className="text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      {client.user.first_name || "—"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Отчество
                    </span>
                    <span className="text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      {client.user.middle_name || "—"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Дата рождения
                    </span>
                    <div className="flex items-center gap-1.5 text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      <Calendar
                        className="size-[15px] shrink-0 text-[var(--text-muted,#718096)]"
                        aria-hidden="true"
                      />
                      <span>
                        {client.user.birth_date
                          ? formatDateOnly(client.user.birth_date)
                          : "Не указана"}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Возраст
                    </span>
                    <span className="text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      {client.age !== null ? `${client.age} лет` : "—"}
                    </span>
                  </div>
                  <div className="hidden sm:block" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Основной телефон
                    </span>
                    <div className="flex items-center gap-1.5 text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      <Phone
                        className="size-[15px] shrink-0 text-[var(--text-muted,#718096)]"
                        aria-hidden="true"
                      />
                      <span>
                        {formatPhoneDisplay(client.user.primary_phone)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] leading-[16px] text-[var(--text-muted,#718096)]">
                      Электронная почта
                    </span>
                    <div className="flex items-center gap-1.5 text-[14px] font-medium leading-[20px] text-[var(--text-primary,#1a202c)]">
                      <Mail
                        className="size-[15px] shrink-0 text-[var(--text-muted,#718096)]"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {client.user.email || "Не указана"}
                      </span>
                    </div>
                  </div>
                  <div className="hidden sm:block" aria-hidden="true" />
                </div>
              </div>
            )}

            {/* Дополнительные контакты (подблок) */}
            <div className="flex flex-col gap-[10px] rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                  Дополнительные контакты
                </span>
                <span className="rounded-full border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted,#718096)]">
                  {formatContactsCountLabel(client.contacts.length)}
                </span>
              </div>

              {client.contacts.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted,#718096)]">
                  Дополнительные контакты не указаны
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {client.contacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex flex-col gap-0.5 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-3 py-2"
                    >
                      <span className="text-[11px] text-[var(--text-muted,#718096)]">
                        {contact.contact_type_name}
                      </span>
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                        {contact.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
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
          <div className="space-y-5 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px] font-semibold text-[var(--text-primary,#1a202c)]">
                Юридический статус и аудит согласий (152-ФЗ, 63-ФЗ)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {client.pdn_confirmed && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={revokeConsentMutation.isPending}
                    onClick={() => revokeConsentMutation.mutate("pdn")}
                  >
                    Отозвать ПДн
                  </Button>
                )}
                {(contractsQuery.data ?? []).some(
                  (c) =>
                    c.contract_type === "marketing" && c.status === "active",
                ) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revokeConsentMutation.isPending}
                    onClick={() => revokeConsentMutation.mutate("marketing")}
                  >
                    Отозвать рекламу
                  </Button>
                )}
                {client.certificate_publication_confirmed && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revokeConsentMutation.isPending}
                    onClick={() =>
                      revokeConsentMutation.mutate("certificate_publication")
                    }
                  >
                    Отозвать публикацию ФИО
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
              <div className="space-y-5">
                {/* 1. Оформлено через ПЭП (63-ФЗ) */}
                <div className="space-y-2.5">
                  <h3 className="text-[12px] font-semibold text-[var(--text-secondary,#4a5568)]">
                    Оформлено через ПЭП (63-ФЗ)
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    {(
                      [
                        "education",
                        "pdn",
                        "marketing",
                        "certificate_publication",
                      ] as const
                    ).map(
                      (contractType) => {
                        const contractsOfType = (
                          contractsQuery.data ?? []
                        ).filter((c) => c.contract_type === contractType);
                        const contract: ClientContract | undefined =
                          contractsOfType.find(
                            (c) => c.status === "active" && c.pep_audit,
                          ) ??
                          contractsOfType.find((c) => c.pep_audit) ??
                          contractsOfType[0];
                        const pepAudit = contract?.pep_audit ?? null;
                        const isSigned = Boolean(contract && pepAudit);
                        const versionDate =
                          pepAudit?.document_effective_from ??
                          pepAudit?.performed_at ??
                          "";

                        return (
                          <div
                            key={`pep-${contractType}`}
                            className="flex flex-col gap-[12px] rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-[14px]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-col gap-[2px]">
                                <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                                  {CONTRACT_TYPE_LABELS[contractType]}
                                </p>
                                <p className="text-[11px] font-medium text-[var(--text-muted,#718096)]">
                                  {isSigned && contract
                                    ? contract.contract_number
                                    : "—"}
                                </p>
                              </div>
                              <StatusBadge
                                status="no_background"
                                showLeadingIcon={isSigned}
                                label={isSigned ? "Действует" : "Не подписано"}
                                className={
                                  isSigned
                                    ? "text-[var(--brand-primary,#2d5a4c)]"
                                    : "text-[var(--text-muted,#718096)]"
                                }
                              />
                            </div>

                            <div className="h-px w-full bg-[var(--border-subtle,#ebe8df)]" />

                            <div className="flex flex-col gap-[6px] text-[12px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary,#4a5568)]">
                                  Дата и время
                                </span>
                                <span
                                  className={
                                    isSigned && pepAudit
                                      ? "font-medium text-[var(--text-primary,#1a202c)]"
                                      : "font-medium text-[var(--text-muted,#718096)]"
                                  }
                                >
                                  {isSigned && pepAudit
                                    ? formatDateTimeShort(pepAudit.performed_at)
                                    : "—"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary,#4a5568)]">
                                  Версия оферты
                                </span>
                                <span
                                  className={
                                    isSigned && pepAudit
                                      ? "font-medium text-[var(--text-primary,#1a202c)]"
                                      : "font-medium text-[var(--text-muted,#718096)]"
                                  }
                                >
                                  {isSigned && pepAudit
                                    ? `${pepAudit.document_version} от ${formatDateOnly(versionDate)}`
                                    : "—"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary,#4a5568)]">
                                  SMS-валидация
                                </span>
                                <span
                                  className={
                                    isSigned && pepAudit?.sign_identifier
                                      ? "font-medium text-[var(--text-primary,#1a202c)]"
                                      : "font-medium text-[var(--text-muted,#718096)]"
                                  }
                                >
                                  {isSigned && pepAudit?.sign_identifier
                                    ? pepAudit.sign_identifier
                                    : "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>

                {/* 2. Оформлено на бумажном носителе (очный контур) */}
                <div className="space-y-2.5">
                  <h3 className="text-[12px] font-semibold text-[var(--text-secondary,#4a5568)]">
                    Оформлено на бумажном носителе (очный контур)
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    {(
                      [
                        "education",
                        "pdn",
                        "marketing",
                        "certificate_publication",
                      ] as const
                    ).map(
                      (contractType) => {
                        const contractsOfType = (
                          contractsQuery.data ?? []
                        ).filter((c) => c.contract_type === contractType);
                        const contract: ClientContract | undefined =
                          contractsOfType.find(
                            (c) => c.status === "active" && c.paper_audit,
                          ) ??
                          contractsOfType.find((c) => c.paper_audit) ??
                          contractsOfType[0];
                        const paperAudit = contract?.paper_audit ?? null;
                        const isSigned = Boolean(contract && paperAudit);
                        const caseNumber =
                          contract?.client_case_number ??
                          client.case_number ??
                          "—";

                        return (
                          <div
                            key={`paper-${contractType}`}
                            className="flex flex-col gap-[12px] rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-[14px]"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-col gap-[2px]">
                                <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                                  {CONTRACT_TYPE_LABELS[contractType]}
                                </p>
                                <p className="text-[11px] font-medium text-[var(--text-muted,#718096)]">
                                  {isSigned && contract
                                    ? contract.contract_number
                                    : "—"}
                                </p>
                              </div>
                              <StatusBadge
                                status="no_background"
                                showLeadingIcon={isSigned}
                                label={isSigned ? "Действует" : "Не подписано"}
                                className={
                                  isSigned
                                    ? "text-[var(--brand-primary,#2d5a4c)]"
                                    : "text-[var(--text-muted,#718096)]"
                                }
                              />
                            </div>

                            <div className="h-px w-full bg-[var(--border-subtle,#ebe8df)]" />

                            <div className="flex flex-col gap-[6px] text-[12px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary,#4a5568)]">
                                  Дата подписания
                                </span>
                                <span
                                  className={
                                    isSigned && paperAudit
                                      ? "font-medium text-[var(--text-primary,#1a202c)]"
                                      : "font-medium text-[var(--text-muted,#718096)]"
                                  }
                                >
                                  {isSigned && paperAudit
                                    ? formatDateOnly(paperAudit.performed_at)
                                    : "—"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary,#4a5568)]">
                                  Номер дела
                                </span>
                                <span
                                  className={
                                    isSigned
                                      ? "font-medium text-[var(--text-primary,#1a202c)]"
                                      : "font-medium text-[var(--text-muted,#718096)]"
                                  }
                                >
                                  {isSigned ? caseNumber : "—"}
                                </span>
                              </div>
                            </div>

                            <div className="flex justify-end pt-1">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setPaperModalError(null);
                                  setPaperSignedDate(
                                    paperAudit
                                      ? formatDateOnly(paperAudit.performed_at)
                                      : "",
                                  );
                                  setPaperModalType(contractType);
                                }}
                              >
                                Заполнить реквизиты
                              </Button>
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Вкладка 2: Обучение (209:3969) */}
      {activeTab === "education" && (
        <ClientLearningTab
          clientId={client.id}
          clientName={fullName}
          isArchived={client.lifecycle_status === "archived"}
        />
      )}

      {/* Tab 3: Сертификаты (209:4181 / 675:2085) */}
      {activeTab === "certificates" && (
        <ClientCertificatesTab
          clientId={clientId}
          initialGroupId={initialGroupId}
          certificatePublicationAllowed={Boolean(
            client.certificate_publication_allowed,
          )}
        />
      )}

      {/* Modal / Заполнение реквизитов бумажного документа (284:2647) */}
      <Dialog
        open={Boolean(paperModalType)}
        onOpenChange={(open) => {
          if (!open) {
            setPaperModalType(null);
            setPaperModalError(null);
          }
        }}
      >
        <DialogContent className="max-w-[500px] rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6 shadow-[0px_12px_32px_0px_rgba(26,31,43,0.12)]">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
              Реквизиты бумажного документа
            </DialogTitle>
            <IconButton
              variant="ghost"
              size="sm"
              aria-label="Закрыть"
              onClick={() => setPaperModalType(null)}
              icon={<X className="size-4" />}
            />
          </DialogHeader>

          {paperModalType && (
            <div className="space-y-4">
              <div className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3 py-2 text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                {CONTRACT_TYPE_LABELS[paperModalType]} ·{" "}
                {(contractsQuery.data ?? []).find(
                  (c) => c.contract_type === paperModalType && c.status === "active",
                )?.contract_number ?? "Новый документ"}
              </div>

              <Input
                label="Дата подписания"
                required
                fieldType="date"
                value={paperSignedDate}
                onChange={(e) => {
                  setPaperSignedDate(e.target.value);
                  setPaperModalError(null);
                }}
                supportingText="Пример ввода: 31.12.1999"
                error={paperModalError ?? undefined}
              />

              <Input
                label="Номер дела"
                value={client.case_number ?? "—"}
                locked
                readOnly
              />

              {paperModalType === "certificate_publication" &&
                client.category === "child" && (
                  <p className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3 py-2 text-[12px] text-[var(--text-secondary,#4a5568)]">
                    {client.parents.length > 0
                      ? `Подписант (законный представитель): ${client.parents[0].parent_name} (${client.parents[0].relation_type_name})`
                      : "Для несовершеннолетнего необходимо сначала привязать законного представителя."}
                  </p>
                )}
            </div>
          )}

          <DialogFooter className="gap-2.5 pt-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setPaperModalType(null)}
            >
              Отмена
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={confirmConsentMutation.isPending}
              onClick={() => {
                if (!paperModalType) return;
                const isoDateTime = toIsoDateTimeFromRu(paperSignedDate);
                if (!isoDateTime) {
                  setPaperModalError(
                    "Укажите корректную дату подписания в формате ДД.ММ.ГГГГ.",
                  );
                  return;
                }
                const signerClientId =
                  paperModalType === "certificate_publication" &&
                  client.category === "child"
                    ? (client.parents[0]?.parent_client ?? null)
                    : null;
                confirmConsentMutation.mutate({
                  contractType: paperModalType,
                  performedAt: isoDateTime,
                  signerClientId,
                });
              }}
            >
              Сохранить реквизиты
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={archiveConfirmOpen}
        onOpenChange={setArchiveConfirmOpen}
        title="Архивировать клиента?"
        description="При переводе клиента в архив все его активные документы (договор об обучении, согласие на обработку ПДн, согласие на рассылку и публикацию ФИО в сертификатах) будут автоматически отозваны, а персональные данные обезличены."
        warningTitle="Обезличивание и восстановление"
        warningDescription="Доступ к личному кабинету будет заблокирован. Обезличенные данные хранятся 180 дней (восстановление возможно по email), после чего уничтожаются безвозвратно."
        confirmLabel="Архивировать и отозвать документы"
        confirmVariant="danger"
        loading={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />
    </div>
  );
}
