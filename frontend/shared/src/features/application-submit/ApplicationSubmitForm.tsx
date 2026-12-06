import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import * as React from "react";
import { z } from "zod";

import {
  createPublicApplication,
} from "../../entities/application/api";
import { getLegalDocuments } from "../../entities/user/api";
import { useDictionaries } from "../../shared/hooks/useDictionaries";
import { normalizePhone } from "../../shared/lib/phone";
import { Button } from "../../shared/ui/button";
import { Checkbox } from "../../shared/ui/checkbox";
import { Input } from "../../shared/ui/input";

const applicationSchema = z.object({
  full_name: z.string().min(2, "Укажите ФИО"),
  email: z.string().email("Некорректный email"),
  phone: z
    .string()
    .min(1, "Укажите телефон")
    .refine(
      (val) => normalizePhone(val) !== null,
      "Введите корректный номер телефона",
    ),
  language_id: z.coerce.number().min(1, "Выберите язык"),
  comment: z.string().optional(),
  consent_accepted: z.literal(true, {
    errorMap: () => ({ message: "Необходимо согласие на обработку персональных данных" }),
  }),
});

type ApplicationFormValues = z.infer<typeof applicationSchema>;

/** Публичная форма подачи заявки на обучение с валидацией и согласием на обработку ПДн. */
export function ApplicationSubmitForm() {
  const { languages } = useDictionaries();
  const legalDocuments = useQuery({
    queryKey: ["users", "legal-documents"],
    queryFn: () => getLegalDocuments("guest_pdn"),
    staleTime: 5 * 60 * 1000,
  });
  const mutation = useMutation({ mutationFn: createPublicApplication });
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationSchema),
  });

  const onSubmit = async (values: ApplicationFormValues) => {
    setFormError(null);
    const normalizedPhone = normalizePhone(values.phone);
    if (!normalizedPhone) return;
    const document = legalDocuments.data?.[0];
    if (!document) {
      setFormError("Не удалось загрузить политику конфиденциальности.");
      return;
    }
    const [firstName, ...lastNameParts] = values.full_name.trim().split(/\s+/);
    try {
      await mutation.mutateAsync({
        first_name: firstName,
        last_name: lastNameParts.join(" ") || undefined,
        email: values.email,
        phone: normalizedPhone,
        target_language_id: values.language_id,
        client_description: values.comment,
        consent_accepted: true,
        sign_method: "checkbox",
        document_version: document.version,
      });
      reset();
    } catch {
      setFormError("Не удалось отправить заявку. Попробуйте позже.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium">ФИО</label>
        <Input {...register("full_name")} placeholder="Иван Иванов" />
        {errors.full_name && (
          <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Email</label>
        <Input type="email" {...register("email")} placeholder="ivan@example.com" />
        {errors.email && (
          <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Телефон</label>
        <Input {...register("phone")} placeholder="+7 (999) 000-00-00" />
        {errors.phone && (
          <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Язык</label>
        <select
          {...register("language_id")}
          className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">Выберите язык</option>
          {(languages.data ?? []).map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.name}
            </option>
          ))}
        </select>
        {errors.language_id && (
          <p className="mt-1 text-xs text-red-600">{errors.language_id.message}</p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Комментарий</label>
        <Input {...register("comment")} placeholder="Удобное время занятий" />
      </div>

      <Controller
        name="consent_accepted"
        control={control}
        render={({ field }) => (
          <Checkbox
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            label="Я даю согласие на обработку персональных данных"
          />
        )}
      />
      {errors.consent_accepted && (
        <p className="mt-1 text-xs text-red-600">{errors.consent_accepted.message}</p>
      )}
      {formError && <p className="text-xs text-red-600">{formError}</p>}

      <Button
        type="submit"
        disabled={isSubmitting || mutation.isPending || legalDocuments.isLoading}
      >
        {isSubmitting || mutation.isPending ? "Отправка..." : "Подать заявку"}
      </Button>
    </form>
  );
}
