import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import {
  Button,
  cn,
  createClient,
  Input,
  normalizePhone,
  useRelationTypes,
} from "@lang-school/shared";

function toIsoDate(ruDate: string): string | null {
  if (!ruDate.trim()) return null;
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(ruDate.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  return `${y}-${m}-${d}`;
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

  // Parent fields for minor
  const [relationTypeId, setRelationTypeId] = React.useState("");
  const [parentLastName, setParentLastName] = React.useState("");
  const [parentFirstName, setParentFirstName] = React.useState("");
  const [parentMiddleName, setParentMiddleName] = React.useState("");
  const [parentPhone, setParentPhone] = React.useState("");
  const [parentEmail, setParentEmail] = React.useState("");

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createClient,
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["users", "clients"] });
      navigate(`/clients/${data.client.id}`);
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ??
        "Не удалось создать профиль клиента. Проверьте заполненные поля.";
      setErrorMsg(detail);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!lastName.trim() || !firstName.trim()) {
      setErrorMsg("Укажите фамилию и имя клиента.");
      return;
    }

    const isoBirth = toIsoDate(birthDate);

    if (isChild) {
      if (!isoBirth) {
        setErrorMsg("Для несовершеннолетнего укажите дату рождения (ДД.ММ.ГГГГ).");
        return;
      }
      if (
        !relationTypeId ||
        !parentLastName.trim() ||
        !parentFirstName.trim() ||
        !parentPhone.trim()
      ) {
        setErrorMsg(
          "Заполните обязательные данные законного представителя и степень родства.",
        );
        return;
      }

      const normalizedChildPhone = normalizePhone(phone);
      if (phone.trim() && !normalizedChildPhone) {
        setErrorMsg("Укажите корректный номер телефона ребёнка (10 цифр).");
        return;
      }

      const normalizedParentPhone = normalizePhone(parentPhone);
      if (!normalizedParentPhone) {
        setErrorMsg("Укажите корректный номер телефона представителя (10 цифр).");
        return;
      }

      mutation.mutate({
        is_child: true,
        last_name: lastName.trim(),
        first_name: firstName.trim(),
        middle_name: middleName.trim(),
        birth_date: isoBirth,
        phone: normalizedChildPhone,
        email: email.trim() || null,
        relation_type_id: Number(relationTypeId),
        parent: {
          last_name: parentLastName.trim(),
          first_name: parentFirstName.trim(),
          middle_name: parentMiddleName.trim(),
          phone: normalizedParentPhone,
          email: parentEmail.trim() || null,
        },
      });
      return;
    }

    if (!phone.trim() && !email.trim()) {
      setErrorMsg("Укажите телефон или электронную почту клиента.");
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (phone.trim() && !normalizedPhone) {
      setErrorMsg("Укажите корректный номер телефона клиента (10 цифр).");
      return;
    }

    mutation.mutate({
      is_child: false,
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      birth_date: isoBirth,
      phone: normalizedPhone,
      email: email.trim() || null,
    });
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <div className="flex items-center gap-3">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]"
        >
          <ArrowLeft className="size-4" />
          Клиенты и представители
        </Link>
        <span className="text-[var(--text-muted,#718096)]">/</span>
        <h1 className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
          Создание профиля клиента
        </h1>
      </div>

      {/* Category Switcher (182:2918 vs 182:3242) */}
      <div className="inline-flex w-fit rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-1">
        <button
          type="button"
          onClick={() => setIsChild(false)}
          className={cn(
            "rounded-[8px] px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer",
            !isChild
              ? "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]"
              : "text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)]",
          )}
        >
          Взрослый клиент (18+)
        </button>
        <button
          type="button"
          onClick={() => setIsChild(true)}
          className={cn(
            "rounded-[8px] px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer",
            isChild
              ? "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)]"
              : "text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)]",
          )}
        >
          Несовершеннолетний (до 18 лет)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            {isChild ? "Персональные данные ребёнка" : "Персональные и контактные данные"}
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
              required={isChild}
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
          <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
              Законный представитель (родитель / опекун)
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Фамилия представителя"
                required
                value={parentLastName}
                onChange={(e) => setParentLastName(e.target.value)}
                placeholder="Иванов"
              />
              <Input
                label="Имя представителя"
                required
                value={parentFirstName}
                onChange={(e) => setParentFirstName(e.target.value)}
                placeholder="Иван"
              />
              <Input
                label="Отчество представителя"
                value={parentMiddleName}
                onChange={(e) => setParentMiddleName(e.target.value)}
                placeholder="Иванович"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Кем приходится"
                required
                fieldType="select"
                value={relationTypeId}
                onChange={(e) => setRelationTypeId(e.target.value)}
                options={(relationTypes.data ?? []).map((rt) => ({
                  value: String(rt.id),
                  label: rt.name,
                }))}
              />
              <Input
                label="Телефон представителя"
                required
                fieldType="phone"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
              />
              <Input
                label="Email представителя"
                fieldType="email"
                value={parentEmail}
                onChange={(e) => setParentEmail(e.target.value)}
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
            variant="secondary"
            size="md"
            onClick={() => navigate("/clients")}
          >
            Отмена
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={mutation.isPending}
          >
            Создать профиль
          </Button>
        </div>
      </form>
    </div>
  );
}
