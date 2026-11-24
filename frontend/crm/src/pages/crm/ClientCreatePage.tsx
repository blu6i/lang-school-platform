import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  Button,
  cn,
  createClient,
  createClientChild,
  formatPhoneMask,
  Input,
  normalizePhone,
  StatusBadge,
  useRelationTypes,
  type ClientListItem,
} from "@lang-school/shared";

import {
  CancelCreateModal,
  RepresentativeSelectModal,
} from "../../components/ClientCreateModals";

function toIsoDate(ruDate: string): string | null {
  if (!ruDate.trim()) return null;
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(ruDate.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  return `${y}-${m}-${d}`;
}

function formatRepresentativePhone(raw: string): string {
  const masked = formatPhoneMask(raw);
  return masked ? `+7 ${masked}` : "Телефон не указан";
}

function getRepresentativeBadge(status: ClientListItem["lifecycle_status"]) {
  if (status === "active") {
    return { status: "active" as const, label: "Активный" };
  }
  if (status === "archived") {
    return { status: "archived" as const, label: "В архиве" };
  }
  return { status: "draft" as const, label: "Черновик" };
}

function extractMutationError(err: unknown): string {
  return (
    (err as { response?: { data?: { detail?: string } } })?.response?.data
      ?.detail ??
    "Не удалось создать профиль клиента. Проверьте заполненные поля."
  );
}

export function ClientCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const relationTypes = useRelationTypes();

  const [isChild, setIsChild] = React.useState(false);

  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");

  // Representative selection for minor
  const [selectedRepresentative, setSelectedRepresentative] =
    React.useState<ClientListItem | null>(null);
  const [relationTypeId, setRelationTypeId] = React.useState("");
  const [representativeAttempted, setRepresentativeAttempted] =
    React.useState(false);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [cancelModalOpen, setCancelModalOpen] = React.useState(false);

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const hasDirtyFields = Boolean(
    lastName.trim() ||
      firstName.trim() ||
      middleName.trim() ||
      birthDate.trim() ||
      phone.trim() ||
      email.trim() ||
      selectedRepresentative ||
      relationTypeId,
  );

  const handleRequestExit = () => {
    if (hasDirtyFields) {
      setCancelModalOpen(true);
    } else {
      navigate("/clients");
    }
  };

  const adultMutation = useMutation({
    mutationFn: createClient,
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["users", "clients"] });
      navigate(`/clients/${data.client.id}`);
    },
    onError: (err: unknown) => {
      setErrorMsg(extractMutationError(err));
    },
  });

  const childMutation = useMutation({
    mutationFn: ({
      parentId,
      payload,
    }: {
      parentId: number;
      payload: Parameters<typeof createClientChild>[1];
    }) => createClientChild(parentId, payload),
    onSuccess: (childProfile) => {
      void queryClient.invalidateQueries({ queryKey: ["users", "clients"] });
      navigate(`/clients/${childProfile.id}`);
    },
    onError: (err: unknown) => {
      setErrorMsg(extractMutationError(err));
    },
  });

  const isSubmitting = adultMutation.isPending || childMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!lastName.trim() || !firstName.trim()) {
      setErrorMsg("Укажите фамилию и имя клиента.");
      return;
    }

    const isoBirth = toIsoDate(birthDate);
    if (!isoBirth) {
      setErrorMsg("Укажите дату рождения клиента (ДД.ММ.ГГГГ).");
      return;
    }

    if (isChild) {
      if (!selectedRepresentative || !relationTypeId) {
        setRepresentativeAttempted(true);
        return;
      }

      const normalizedChildPhone = normalizePhone(phone);
      if (phone.trim() && !normalizedChildPhone) {
        setErrorMsg("Укажите корректный номер телефона ребёнка (10 цифр).");
        return;
      }

      childMutation.mutate({
        parentId: selectedRepresentative.id,
        payload: {
          last_name: lastName.trim(),
          first_name: firstName.trim(),
          middle_name: middleName.trim(),
          birth_date: isoBirth,
          phone: normalizedChildPhone,
          email: email.trim() || null,
          relation_type_id: Number(relationTypeId),
        },
      });
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) {
      setErrorMsg("Укажите корректный основной телефон клиента (10 цифр).");
      return;
    }

    adultMutation.mutate({
      is_child: false,
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      birth_date: isoBirth,
      phone: normalizedPhone,
      email: email.trim() || null,
    });
  };

  const repFullName = selectedRepresentative
    ? [
        selectedRepresentative.user.last_name,
        selectedRepresentative.user.first_name,
        selectedRepresentative.user.middle_name,
      ]
        .filter(Boolean)
        .join(" ") || `Клиент #${selectedRepresentative.id}`
    : "";

  const repMeta = selectedRepresentative
    ? (() => {
        const phoneText = formatRepresentativePhone(
          selectedRepresentative.user.primary_phone ||
            selectedRepresentative.user.phone,
        );
        return selectedRepresentative.user.email
          ? `${phoneText}  ·  ${selectedRepresentative.user.email}`
          : phoneText;
      })()
    : "";

  const repBadge = selectedRepresentative
    ? getRepresentativeBadge(selectedRepresentative.lifecycle_status)
    : null;

  const repMissingError = representativeAttempted && !selectedRepresentative;
  const relationMissingError = representativeAttempted && !relationTypeId;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleRequestExit}
          className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]"
        >
          <ArrowLeft className="size-4" />
          Клиенты и представители
        </button>
        <span className="text-[13px] text-[var(--text-muted,#718096)]">/</span>
        <h1 className="text-[20px] font-bold text-[var(--text-primary,#1a202c)]">
          Создание профиля клиента
        </h1>
      </div>

      {/* Client Type Tabs */}
      <div className="inline-flex w-fit items-center gap-1 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-1">
        <button
          type="button"
          onClick={() => {
            setIsChild(false);
            setErrorMsg(null);
            setRepresentativeAttempted(false);
          }}
          className={cn(
            "cursor-pointer rounded-[7px] px-3.5 py-[7px] text-[13px] transition-colors",
            !isChild
              ? "bg-[var(--brand-primary,#2d5a4c)] font-semibold text-white"
              : "font-medium text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]",
          )}
        >
          Взрослый клиент (18+)
        </button>
        <button
          type="button"
          onClick={() => {
            setIsChild(true);
            setErrorMsg(null);
          }}
          className={cn(
            "cursor-pointer rounded-[7px] px-3.5 py-[7px] text-[13px] transition-colors",
            isChild
              ? "bg-[var(--brand-primary,#2d5a4c)] font-semibold text-white"
              : "font-medium text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]",
          )}
        >
          Несовершеннолетний (до 18 лет)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-[22px]">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            {isChild
              ? "Персональные данные ребёнка"
              : "Персональные и контактные данные"}
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Фамилия"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Иванов"
            />
            <Input
              label="Имя"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder={isChild ? "Максим" : "Иван"}
            />
            <Input
              label="Отчество"
              value={middleName}
              onChange={(e) => setMiddleName(e.target.value)}
              placeholder="Иванович"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Дата рождения"
              required
              fieldType="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              supportingText="Формат: ДД.ММ.ГГГГ"
            />
            <Input
              label="Основной телефон"
              required={!isChild}
              fieldType="phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Электронная почта"
              fieldType="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        {isChild && (
          <div
            className={cn(
              "flex flex-col gap-4 rounded-[12px] bg-[var(--surface-card-base,white)] px-6 py-[22px]",
              repMissingError
                ? "border-[1.5px] border-[#b91c1c]"
                : "border border-[var(--border-subtle,#ebe8df)]",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Законный представитель (родитель / опекун)
              </h2>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPickerOpen(true)}
                leadingIcon={<Search className="size-4" />}
              >
                {selectedRepresentative
                  ? "Сменить из списка"
                  : "Найти из списка"}
              </Button>
            </div>

            {selectedRepresentative && repBadge ? (
              <div className="flex items-center justify-between gap-4 rounded-[10px] border-[1.5px] border-[var(--brand-primary,#2d5a4c)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-[14px]">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                    {repFullName}
                  </span>
                  <span className="truncate text-[13px] text-[var(--text-secondary,#4a5568)]">
                    {repMeta}
                  </span>
                </div>
                <StatusBadge
                  status={repBadge.status}
                  label={repBadge.label}
                />
              </div>
            ) : repMissingError ? (
              <div className="flex items-center gap-2.5 rounded-[10px] border border-[var(--status-canceled-fg,#c0392b)] bg-[var(--status-canceled-bg,#fdf0ed)] px-4 py-[14px]">
                <AlertCircle className="size-4 shrink-0 text-[var(--status-canceled-fg,#c0392b)]" />
                <p className="text-[13px] font-medium text-[var(--status-canceled-fg,#c0392b)]">
                  Законный представитель не выбран. Выберите представителя через
                  «Найти из списка».
                </p>
              </div>
            ) : (
              <div className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-[14px]">
                <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                  Законный представитель не выбран.
                </p>
              </div>
            )}

            <div className="w-full sm:w-[346px]">
              <Input
                label="Кем приходится"
                required
                fieldType="select"
                disabled={!selectedRepresentative}
                value={relationTypeId}
                onChange={(e) => setRelationTypeId(e.target.value)}
                error={relationMissingError ? "Выберите значение" : undefined}
                options={(relationTypes.data ?? []).map((rt) => ({
                  value: String(rt.id),
                  label: rt.name,
                }))}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={handleRequestExit}
          >
            Отмена
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={isSubmitting}
          >
            Создать профиль
          </Button>
        </div>
      </form>

      <RepresentativeSelectModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        selectedId={selectedRepresentative?.id}
        onSelect={(client) => {
          setSelectedRepresentative(client);
          setRepresentativeAttempted(false);
        }}
      />

      <CancelCreateModal
        open={cancelModalOpen}
        onOpenChange={setCancelModalOpen}
        onConfirmExit={() => navigate("/clients")}
      />
    </div>
  );
}
