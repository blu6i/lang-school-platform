import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, X } from "lucide-react";

import {
  Button,
  Checkbox,
  createPublicApplication,
  Dialog,
  DialogContent,
  type GroupApplication,
  IconButton,
  Input,
  useLanguages,
  useLevels,
  useRelationTypes,
} from "@lang-school/shared";

function toIsoDate(ruDate: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(ruDate.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  return `${y}-${m}-${d}`;
}

export function GuestApplicationSection() {
  const languages = useLanguages();
  const levels = useLevels();
  const relationTypes = useRelationTypes();

  const [isChild, setIsChild] = React.useState(false);
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [languageId, setLanguageId] = React.useState("");
  const [levelId, setLevelId] = React.useState("");
  const [description, setDescription] = React.useState("");

  const [childLastName, setChildLastName] = React.useState("");
  const [childFirstName, setChildFirstName] = React.useState("");
  const [childMiddleName, setChildMiddleName] = React.useState("");
  const [childBirthDate, setChildBirthDate] = React.useState("");
  const [relationTypeId, setRelationTypeId] = React.useState("");

  const [consentAccepted, setConsentAccepted] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = React.useState<GroupApplication | null>(
    null,
  );

  const mutation = useMutation({
    mutationFn: createPublicApplication,
    onSuccess: (data) => {
      setSubmittedApp(data);
      setFormError(null);
    },
    onError: () => {
      setFormError(
        "Не удалось отправить заявку. Проверьте корректность заполненных полей.",
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!lastName.trim() || !firstName.trim() || !phone.trim() || !languageId) {
      setFormError("Пожалуйста, заполните все обязательные поля (*).");
      return;
    }

    if (!consentAccepted) {
      setFormError("Необходимо согласие на обработку персональных данных.");
      return;
    }

    let childPayload: {
      first_name: string;
      last_name: string;
      middle_name?: string;
      birth_date: string;
      relation_type_id: number;
    } | null = null;

    if (isChild) {
      const isoBirth = toIsoDate(childBirthDate);
      if (
        !childLastName.trim() ||
        !childFirstName.trim() ||
        !isoBirth ||
        !relationTypeId
      ) {
        setFormError(
          "Заполните данные ребёнка (ФИО, дату рождения ДД.ММ.ГГГГ и степень родства).",
        );
        return;
      }
      childPayload = {
        last_name: childLastName.trim(),
        first_name: childFirstName.trim(),
        middle_name: childMiddleName.trim(),
        birth_date: isoBirth,
        relation_type_id: Number(relationTypeId),
      };
    }

    const digits = phone.replace(/\D/g, "");
    const normalizedPhone = digits.length === 10 ? `+7${digits}` : phone.trim();

    mutation.mutate({
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      phone: normalizedPhone,
      email: email.trim(),
      target_language_id: Number(languageId),
      target_level_id: levelId ? Number(levelId) : null,
      client_description: description.trim(),
      consent_accepted: consentAccepted,
      sign_method: "checkbox",
      document_version: "1.0",
      child: childPayload,
    });
  };

  return (
    <>
      <div
        id="feedback-form"
        className="mx-auto flex max-w-6xl flex-col items-start justify-center gap-12 lg:flex-row"
      >
        {/* Info Column (235:2614) */}
        <div className="flex w-full flex-col gap-6 lg:max-w-[400px]">
          <div className="flex flex-col gap-3">
            <span className="inline-flex w-fit rounded-full bg-[var(--brand-accent-light,#fdf6ed)] px-2.5 py-1 text-[12px] font-semibold text-[var(--brand-primary,#2d5a4c)]">
              Первичная заявка
            </span>
            <h2 className="text-[30px] font-bold leading-tight text-[var(--text-primary,#1a202c)]">
              Оставьте заявку на обучение
            </h2>
            <p className="text-[15px] leading-[1.5] text-[var(--text-secondary,#4a5568)]">
              Укажите имя и телефон — администратор перезвонит в течение 15 минут,
              уточнит ваши пожелания и поможет подобрать подходящую группу.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3">
              <Check className="mt-0.5 size-[18px] shrink-0 text-[var(--brand-primary,#2d5a4c)]" />
              <div className="space-y-0.5">
                <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                  Подбор по расписанию и цели
                </p>
                <p className="text-[12px] text-[var(--text-secondary,#4a5568)]">
                  Учитываем удобные часы, язык, уровень и задачу обучения.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3">
              <Check className="mt-0.5 size-[18px] shrink-0 text-[var(--brand-primary,#2d5a4c)]" />
              <div className="space-y-0.5">
                <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                  Бесплатная консультация
                </p>
                <p className="text-[12px] text-[var(--text-secondary,#4a5568)]">
                  Поможем определить текущий уровень и выбрать формат занятий.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Feedback Form Card (235:2638) */}
        <form
          onSubmit={handleSubmit}
          className="flex w-full flex-col gap-5 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-8 shadow-[0px_10px_28px_0px_rgba(26,31,43,0.06)] lg:max-w-[540px]"
        >
          <div className="space-y-1">
            <h3 className="text-[20px] font-semibold text-[var(--text-primary,#1a202c)]">
              Форма обратной связи
            </h3>
            <p className="text-[13px] text-[var(--text-muted,#718096)]">
              Поля со звёздочкой * обязательны для заполнения
            </p>
          </div>

          <Checkbox
            checked={isChild}
            onCheckedChange={setIsChild}
            label="Заявка на обучение ребёнка (несовершеннолетнего)"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label={isChild ? "Фамилия представителя" : "Фамилия"}
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Иванов"
            />
            <Input
              label={isChild ? "Имя представителя" : "Имя"}
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Иван"
            />
          </div>

          <Input
            label={isChild ? "Отчество представителя" : "Отчество"}
            value={middleName}
            onChange={(e) => setMiddleName(e.target.value)}
            placeholder="Иванович"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Телефон"
              required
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

          {isChild && (
            <div className="space-y-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-4">
              <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                Данные ребёнка
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Фамилия ребёнка"
                  required
                  value={childLastName}
                  onChange={(e) => setChildLastName(e.target.value)}
                  placeholder="Иванов"
                />
                <Input
                  label="Имя ребёнка"
                  required
                  value={childFirstName}
                  onChange={(e) => setChildFirstName(e.target.value)}
                  placeholder="Максим"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Дата рождения"
                  required
                  fieldType="date"
                  value={childBirthDate}
                  onChange={(e) => setChildBirthDate(e.target.value)}
                />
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
              </div>
              <Input
                label="Отчество ребёнка"
                value={childMiddleName}
                onChange={(e) => setChildMiddleName(e.target.value)}
                placeholder="Иванович"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Язык обучения"
              required
              fieldType="select"
              value={languageId}
              onChange={(e) => setLanguageId(e.target.value)}
              options={(languages.data ?? []).map((lang) => ({
                value: String(lang.id),
                label: lang.name,
              }))}
            />
            <Input
              label="Текущий уровень"
              fieldType="select"
              value={levelId}
              onChange={(e) => setLevelId(e.target.value)}
              options={(levels.data ?? []).map((lvl) => ({
                value: String(lvl.id),
                label: `${lvl.code} — ${lvl.name}`,
              }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[var(--text-secondary,#4a5568)]">
              Комментарий и пожелания
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Удобное время занятий, цели обучения..."
              className="w-full rounded-[var(--radius-md,8px)] border border-[var(--border-input,#d9d5ca)] bg-[var(--surface-input,white)] px-3 py-2 text-[14px] text-[var(--text-primary,#1a202c)] placeholder:text-[var(--text-muted,#718096)] outline-none focus:border-2 focus:border-[var(--border-focus,#2d5a4c)]"
            />
          </div>

          <Checkbox
            checked={consentAccepted}
            onCheckedChange={setConsentAccepted}
            label="Согласен на обработку персональных данных в соответствии с 152-ФЗ *"
          />

          {formError && (
            <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
              {formError}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={mutation.isPending}
            className="w-full"
          >
            Отправить заявку
          </Button>
        </form>
      </div>

      {/* Confirmation Modal (239:2645) */}
      <Dialog
        open={Boolean(submittedApp)}
        onOpenChange={(open) => {
          if (!open) setSubmittedApp(null);
        }}
      >
        <DialogContent className="max-w-[440px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-8 pb-8 pt-6 shadow-[0px_12px_32px_0px_rgba(26,31,43,0.12)]">
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="flex w-full justify-end">
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => setSubmittedApp(null)}
                aria-label="Закрыть"
                className="bg-[var(--surface-card-subtle,#faf9f5)]"
                icon={<X className="size-4" />}
              />
            </div>

            <div className="flex size-14 items-center justify-center rounded-full border border-[var(--brand-primary,#2d5a4c)] bg-[var(--status-live-bg,#ebf5f0)] text-[var(--brand-primary,#2d5a4c)]">
              <Check className="size-6" />
            </div>

            <div className="space-y-2">
              <h3 className="text-[20px] font-semibold text-[var(--text-primary,#1a202c)]">
                Заявка успешно отправлена
              </h3>
              <p className="text-[14px] leading-[1.5] text-[var(--text-secondary,#4a5568)]">
                Спасибо за обращение! Мы получили ваши контакты — администратор
                перезвонит в течение 15 минут, уточнит пожелания и поможет
                подобрать подходящую группу.
              </p>
            </div>

            <div className="w-full space-y-1 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                Номер заявки: #REQ-{submittedApp?.id}
              </p>
              <p className="text-[12px] text-[var(--text-muted,#718096)]">
                График обработки: Пн–Сб, 09:00–21:00
              </p>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => setSubmittedApp(null)}
            >
              Понятно
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
