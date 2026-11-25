import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { createApplication } from "../../entities/application/api";
import { useDictionaries } from "../../shared/hooks/useDictionaries";
import { normalizePhone } from "../../shared/lib/phone";
import { Button } from "../../shared/ui/button";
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
});

type ApplicationFormValues = z.infer<typeof applicationSchema>;

export function ApplicationSubmitForm() {
  const { languages } = useDictionaries();
  const mutation = useMutation({ mutationFn: createApplication });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationSchema),
  });

  const onSubmit = async (values: ApplicationFormValues) => {
    const normalizedPhone = normalizePhone(values.phone);
    if (!normalizedPhone) return;
    await mutation.mutateAsync({
      ...values,
      phone: normalizedPhone,
    });
    reset();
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

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Отправка..." : "Подать заявку"}
      </Button>
    </form>
  );
}
