import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  Button,
  createTeacher,
  extractApiError,
  formatPhoneMask,
  Input,
  normalizePhone,
  parseRuDateToIso,
  type TeacherDetail,
  type TeacherQualificationInput,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import { InviteCreatedModal } from "../../components/StaffModals";
import { TeacherQualificationModal } from "../../components/TeacherModals";

/** Страница создания карточки преподавателя с личными данными и квалификациями. */
export function TeacherCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { languages, levels } = useDictionaries();
  const languagesList = React.useMemo(() => languages.data ?? [], [languages.data]);
  const levelsList = React.useMemo(() => levels.data ?? [], [levels.data]);

  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [qualifications, setQualifications] = React.useState<
    TeacherQualificationInput[]
  >([]);
  const [qualModalOpen, setQualModalOpen] = React.useState(false);
  const [createdTeacher, setCreatedTeacher] = React.useState<TeacherDetail | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: createTeacher,
    onSuccess: (created) => {
      toast.success("Преподаватель создан, приглашение в CRM отправлено на email.");
      void queryClient.invalidateQueries({ queryKey: ["teachers"] });
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      if (created.invite_path) {
        setCreatedTeacher(created);
      } else {
        navigate(`/teachers/${created.id}`);
      }
    },
    onError: (err) => {
      const msg = extractApiError(err, "Не удалось создать карточку преподавателя.");
      setFormError(msg);
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!lastName.trim() || !firstName.trim()) {
      setFormError("Укажите фамилию и имя преподавателя.");
      return;
    }
    const isoBirthDate = parseRuDateToIso(birthDate);
    if (!isoBirthDate) {
      setFormError("Укажите корректную дату рождения в формате ДД.ММ.ГГГГ.");
      return;
    }
    const normalizedPhone = normalizePhone(phone) ?? "";
    if (!/^\+7\d{10}$/.test(normalizedPhone)) {
      setFormError("Введите корректный российский номер телефона (+7XXXXXXXXXX).");
      return;
    }
    if (!email.trim()) {
      setFormError("Укажите email преподавателя для доступа в CRM.");
      return;
    }

    createMutation.mutate({
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      birth_date: isoBirthDate,
      phone: normalizedPhone,
      email: email.trim().toLowerCase(),
      qualifications,
    });
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/teachers"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-muted,#718096)] transition-colors hover:text-[var(--text-primary,#1a202c)]"
        >
          <ArrowLeft className="size-4" />
          Преподавательский состав
        </Link>
        <span className="text-[14px] text-[var(--text-muted,#718096)]">/</span>
        <h1 className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
          Новый преподаватель
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <section className="flex flex-col gap-5 rounded-[12px] border border-[#ebe8df] bg-white p-6">
          <h2 className="text-[16px] font-semibold text-[#1a202c]">
            Персональные и контактные данные
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Фамилия"
              required
              maxLength={48}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Иванова"
            />
            <Input
              label="Имя"
              required
              maxLength={48}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Анна"
            />
            <Input
              label="Отчество"
              maxLength={64}
              value={middleName}
              onChange={(e) => setMiddleName(e.target.value)}
              placeholder="Сергеевна"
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
              label="Телефон"
              required
              fieldType="phone"
              value={phone}
              onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
            />
            <Input
              label="Email"
              required
              fieldType="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teacher@school.ru"
              supportingText="Используется для входа в CRM и отправки приглашения"
            />
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-[12px] border border-[#ebe8df] bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#1a202c]">
                Языковые компетенции
              </h2>
              <p className="text-[13px] text-[#718096]">
                Можно указать несколько языков (один подтверждённый уровень на язык)
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQualModalOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Добавить компетенцию
            </Button>
          </div>

          {qualifications.length === 0 ? (
            <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] px-4 py-6 text-center text-[13px] text-[#718096]">
              Компетенции пока не добавлены. Вы можете добавить их сейчас или позже в паспорте преподавателя.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {qualifications.map((q) => {
                const lang = languagesList.find((l) => l.id === q.language);
                const lvl = levelsList.find((l) => l.id === q.level);
                return (
                  <div
                    key={q.language}
                    className="flex items-center justify-between rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-[14px] font-semibold text-[#1a202c]">
                        {lang?.name ?? `Язык #${q.language}`}
                      </span>
                      <span className="rounded-full bg-[#ebf5f0] px-2.5 py-0.5 text-[12px] font-semibold text-[#1e6b4d]">
                        {lvl ? `${lvl.code} — ${lvl.name}` : `Уровень #${q.level}`}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setQualifications((prev) =>
                          prev.filter((item) => item.language !== q.language),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4 text-[#c0392b]" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {formError && (
          <div className="rounded-[10px] border border-[#e53e3e]/30 bg-[#fff5f5] px-4 py-3 text-[13px] text-[#c53030]">
            {formError}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/teachers")}
            disabled={createMutation.isPending}
          >
            Отмена
          </Button>
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Создание..." : "Создать преподавателя"}
          </Button>
        </div>
      </form>

      <TeacherQualificationModal
        open={qualModalOpen}
        onOpenChange={setQualModalOpen}
        languages={languagesList}
        levels={levelsList}
        excludedLanguageIds={qualifications.map((q) => q.language)}
        onSubmit={(item) => {
          setQualifications((prev) => [...prev, item]);
          setQualModalOpen(false);
        }}
      />

      {createdTeacher && createdTeacher.invite_path && (
        <InviteCreatedModal
          open
          onOpenChange={(open) => {
            if (!open) navigate(`/teachers/${createdTeacher.id}`);
          }}
          title="Преподаватель создан"
          fullName={
            [
              createdTeacher.last_name,
              createdTeacher.first_name,
              createdTeacher.middle_name,
            ]
              .filter(Boolean)
              .join(" ")
          }
          email={createdTeacher.email}
          role="teacher"
          invitePath={createdTeacher.invite_path}
          expiresInHours={createdTeacher.expires_in_hours ?? 48}
          finishLabel="Перейти к профилю"
          onFinish={() => navigate(`/teachers/${createdTeacher.id}`)}
        />
      )}
    </section>
  );
}
