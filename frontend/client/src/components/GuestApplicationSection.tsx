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
} from "@lang-school/shared";

export function GuestApplicationSection() {
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [comment, setComment] = React.useState("");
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
      setName("");
      setPhone("");
      setComment("");
      setConsentAccepted(false);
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

    if (!name.trim() || !phone.trim()) {
      setFormError("Пожалуйста, заполните все обязательные поля (*).");
      return;
    }

    if (!consentAccepted) {
      setFormError(
        "Необходимо согласие на обработку персональных данных в соответствии с политикой конфиденциальности.",
      );
      return;
    }

    const digits = phone.replace(/\D/g, "");
    const normalizedPhone = digits.length === 10 ? `+7${digits}` : phone.trim();

    mutation.mutate({
      first_name: name.trim(),
      phone: normalizedPhone,
      client_description: comment.trim(),
      consent_accepted: consentAccepted,
      sign_method: "checkbox",
      document_version: "1.0",
    });
  };

  return (
    <>
      <div
        id="feedback-form"
        className="mx-auto flex max-w-6xl flex-col items-start justify-center gap-14 lg:flex-row"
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

          <Input
            label="Имя"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Анна Смирнова"
          />

          <Input
            label="Номер телефона"
            required
            fieldType="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            supportingText="Пример ввода: +7 (999) 999-99-99"
          />

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
                Комментарий
              </label>
              <span className="text-[12px] text-[var(--text-muted,#718096)]">
                Необязательно
              </span>
            </div>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Расскажите о ваших предпочтениях: удобные дни и часы занятий, интересующий язык и текущий уровень, а также цель обучения (для работы, учёбы, путешествий, экзамена или для ребёнка)."
              className="h-[120px] w-full resize-none rounded-[var(--radius-md,8px)] border border-[var(--border-input,#d9d5ca)] bg-[var(--surface-input,white)] px-3.5 py-3 text-[13px] leading-[1.5] text-[var(--text-primary,#1a202c)] placeholder:text-[var(--text-muted,#718096)] outline-none focus:border-2 focus:border-[var(--border-focus,#2d5a4c)] focus:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]"
            />
            <p className="text-[12px] text-[var(--text-muted,#718096)]">
              Можно оставить пустым — администратор уточнит все детали по телефону
            </p>
          </div>

          <div className="pt-1">
            <Checkbox
              checked={consentAccepted}
              onCheckedChange={setConsentAccepted}
              label="Я даю согласие на обработку персональных данных в соответствии с политикой конфиденциальности *"
              labelClassName="text-[13px] leading-[1.45] text-[var(--text-secondary,#4a5568)]"
            />
          </div>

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
            Отправить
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
