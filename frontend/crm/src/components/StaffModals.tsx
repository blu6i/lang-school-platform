import * as React from "react";
import { Check, Copy, Plus, X } from "lucide-react";
import {
  AccountStatusBadge,
  Button,
  Dialog,
  extractPhoneDigits,
  figmaIcons,
  formatPhoneMask,
  normalizePhone,
  RoleBadge,
  USER_ROLE_LABELS,
  useDictionaries,
  type CreateStaffPayload,
  type CreateStaffResponse,
  type EmployeeRole,
  type StaffMember,
  type StaffQualificationInput,
  type UpdateStaffPayload,
} from "@lang-school/shared";

const ROLE_OPTIONS: { value: EmployeeRole; label: string; hint: string }[] = [
  {
    value: "admin",
    label: USER_ROLE_LABELS.admin,
    hint: "Полный доступ ко всем разделам CRM, управлению персоналом и настройкам.",
  },
  {
    value: "manager",
    label: USER_ROLE_LABELS.manager,
    hint: "Работа с заявками, клиентами, расписанием и составом учебных групп.",
  },
  {
    value: "methodist",
    label: USER_ROLE_LABELS.methodist,
    hint: "Управление учебными планами, просмотр групп, журналов и расписания.",
  },
  {
    value: "teacher",
    label: USER_ROLE_LABELS.teacher,
    hint: "Просмотр собственного расписания, своих учебных групп и ведение журнала.",
  },
];

interface StaffCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  createdResult: CreateStaffResponse | null;
  onSubmit: (payload: CreateStaffPayload) => void;
  onFinish: () => void;
}

/**
 * Модальное окно создания сотрудника CRM с условным блоком компетенций преподавателя
 * и экраном выдачи одноразовой ссылки-приглашения.
 */
export function StaffCreateModal({
  open,
  onOpenChange,
  loading,
  createdResult,
  onSubmit,
  onFinish,
}: StaffCreateModalProps) {
  const { languages, levels } = useDictionaries();

  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [phoneDigits, setPhoneDigits] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<EmployeeRole>("manager");
  const [hireDate, setHireDate] = React.useState("");
  const [qualifications, setQualifications] = React.useState<
    { languageId: string; levelId: string }[]
  >([]);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setLastName("");
      setFirstName("");
      setMiddleName("");
      setBirthDate("");
      setPhoneDigits("");
      setEmail("");
      setRole("manager");
      setHireDate("");
      setQualifications([]);
      setFormError(null);
      setCopied(false);
    }
  }, [open]);

  const handleAddQualification = () => {
    const firstLang = languages.data?.[0]?.id ? String(languages.data[0].id) : "";
    const firstLevel = levels.data?.[0]?.id ? String(levels.data[0].id) : "";
    setQualifications((prev) => [
      ...prev,
      { languageId: firstLang, levelId: firstLevel },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!lastName.trim() || !firstName.trim()) {
      setFormError("Укажите фамилию и имя сотрудника.");
      return;
    }
    if (phoneDigits.length !== 10) {
      setFormError("Введите корректный 10-значный номер телефона.");
      return;
    }
    if (!email.trim()) {
      setFormError("Укажите email сотрудника для входа в CRM.");
      return;
    }
    if (role === "teacher" && !birthDate) {
      setFormError("Для роли «Преподаватель» необходимо указать дату рождения.");
      return;
    }

    const parsedQuals: StaffQualificationInput[] = [];
    if (role === "teacher") {
      for (const q of qualifications) {
        if (q.languageId && q.levelId) {
          parsedQuals.push({
            language_id: Number(q.languageId),
            level_id: Number(q.levelId),
          });
        }
      }
    }

    onSubmit({
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      birth_date: birthDate || null,
      phone: normalizePhone(phoneDigits) ?? "",
      email: email.trim().toLowerCase(),
      role,
      hire_date: hireDate || null,
      qualifications: parsedQuals,
    });
  };

  const inviteUrl = createdResult
    ? `${window.location.origin}${createdResult.invite_path}`
    : "";

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (createdResult) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <div className="w-[560px] max-w-[95vw] rounded-[16px] border border-[#e8e3db] bg-white p-[24px] shadow-[0px_10px_28px_0px_#141a1f1a]">
          <div className="flex items-start justify-between border-b border-[#ebe8de] pb-[12px]">
            <h2 className="text-[18px] font-semibold text-[#1c242e]">
              Сотрудник создан
            </h2>
            <button
              type="button"
              onClick={onFinish}
              className="rounded-md p-1 text-[#737a87] hover:bg-[#f6f4ef] hover:text-[#1c242e]"
              aria-label="Закрыть"
            >
              <X className="size-5" />
            </button>
          </div>

          <div className="mt-[18px] flex items-center gap-[12px] rounded-[12px] border border-[#a7f3d0] bg-[#ecfdf5] p-[14px]">
            <img src={figmaIcons.check} alt="" className="size-5 shrink-0" />
            <div className="flex flex-col gap-[6px]">
              <p className="text-[14px] font-semibold text-[#1c242e]">
                {createdResult.employee.full_name}
              </p>
              <div className="flex flex-wrap items-center gap-[6px]">
                <RoleBadge role={createdResult.employee.role} />
                <AccountStatusBadge status={createdResult.employee.account_status} />
              </div>
            </div>
          </div>

          <div className="mt-[18px] flex flex-col gap-[8px]">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Одноразовая ссылка-приглашение
            </label>
            <div className="flex items-center gap-[8px]">
              <div className="flex h-[40px] min-w-0 flex-1 items-center rounded-[8px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] px-[12px]">
                <span className="truncate text-[13px] text-[#1a202c]">
                  {inviteUrl}
                </span>
              </div>
              <Button
                type="button"
                variant="primary"
                size="md"
                leadingIcon={<Copy className="size-4" />}
                onClick={() => void handleCopyInvite()}
              >
                Скопировать ссылку
              </Button>
            </div>
            <div className="flex items-center gap-[6px] text-[12px]">
              {copied ? (
                <>
                  <Check className="size-3.5 text-[#047857]" />
                  <span className="font-medium text-[#047857]">
                    Скопировано · Срок действия ссылки — {createdResult.expires_in_hours} часов
                  </span>
                </>
              ) : (
                <span className="text-[#737a87]">
                  Срок действия ссылки — {createdResult.expires_in_hours} часов
                </span>
              )}
            </div>
          </div>

          <div className="mt-[24px] flex justify-end">
            <Button type="button" variant="primary" size="md" onClick={onFinish}>
              Готово
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  const selectedRoleInfo = ROLE_OPTIONS.find((opt) => opt.value === role);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-[640px] max-w-[95vw] overflow-y-auto rounded-[16px] border border-[#e8e3db] bg-white p-[24px] shadow-[0px_10px_28px_0px_#141a1f1a]"
      >
        <div className="flex items-start justify-between border-b border-[#ebe8de] pb-[12px]">
          <div>
            <h2 className="text-[18px] font-semibold text-[#1c242e]">
              Добавить сотрудника
            </h2>
            <p className="mt-[2px] text-[13px] text-[#737a87]">
              {role === "teacher"
                ? "Выбрана роль «Преподаватель» — укажите языковые компетенции"
                : "Заполните данные и назначьте роль доступа в CRM"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1 text-[#737a87] hover:bg-[#f6f4ef] hover:text-[#1c242e]"
            aria-label="Закрыть"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-[18px] flex flex-col gap-[16px]">
          {formError && (
            <div className="rounded-[8px] border border-[#f5c6cb] bg-[#fdf2f2] px-3 py-2 text-[13px] text-[#c0392b]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Фамилия *
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Козлов"
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              />
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Имя *
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Дмитрий"
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Отчество
              </label>
              <input
                type="text"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                placeholder="Сергеевич"
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              />
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Дата рождения {role === "teacher" ? "*" : ""}
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.inputDate} alt="" className="size-5 shrink-0" />
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Телефон *
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.phone} alt="" className="size-5 shrink-0" />
                <span className="text-[14px] text-[#4a5568]">+7</span>
                <span className="h-[20px] w-px bg-[#d9d5ca]" />
                <input
                  type="tel"
                  value={formatPhoneMask(phoneDigits)}
                  onChange={(e) =>
                    setPhoneDigits(extractPhoneDigits(e.target.value) ?? "")
                  }
                  placeholder="(925) 345-67-89"
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none placeholder:text-[#718096]"
                />
              </div>
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Email *
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.email} alt="" className="size-5 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kozlov@speakflow.ru"
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none placeholder:text-[#718096]"
                />
              </div>
              <p className="text-[11px] text-[#737a87]">
                Используется для входа и отправки приглашения
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Роль *
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as EmployeeRole)}
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {selectedRoleInfo && (
                <p className="text-[11px] leading-[15px] text-[#737a87]">
                  {selectedRoleInfo.hint}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Дата найма
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.inputDate} alt="" className="size-5 shrink-0" />
                <input
                  type="date"
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none"
                />
              </div>
            </div>
          </div>

          {role === "teacher" && (
            <div className="flex flex-col gap-[10px] rounded-[12px] border border-[#e8e3db] bg-[#faf9f5] p-[15px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#1c242e]">
                  Языковые компетенции
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leadingIcon={<Plus className="size-3.5" />}
                  onClick={handleAddQualification}
                >
                  Добавить язык
                </Button>
              </div>
              {qualifications.length === 0 ? (
                <p className="text-[12px] text-[#737a87]">
                  Компетенции можно добавить сейчас или позже в карточке преподавателя.
                </p>
              ) : (
                <div className="flex flex-col gap-[8px]">
                  {qualifications.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-[10px]">
                      <select
                        value={item.languageId}
                        onChange={(e) =>
                          setQualifications((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, languageId: e.target.value }
                                : row,
                            ),
                          )
                        }
                        className="h-[40px] flex-1 rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none"
                      >
                        {(languages.data ?? []).map((lang) => (
                          <option key={lang.id} value={lang.id}>
                            {lang.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={item.levelId}
                        onChange={(e) =>
                          setQualifications((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, levelId: e.target.value } : row,
                            ),
                          )
                        }
                        className="h-[40px] flex-1 rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none"
                      >
                        {(levels.data ?? []).map((lvl) => (
                          <option key={lvl.id} value={lvl.id}>
                            {lvl.code} · {lvl.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setQualifications((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="rounded p-1.5 text-[#737a87] hover:bg-white hover:text-[#b91c1c]"
                        aria-label="Удалить компетенцию"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-[24px] flex items-center justify-end gap-[10px]">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button type="submit" variant="primary" size="md" loading={loading}>
            Создать и сформировать приглашение
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

interface StaffEditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: StaffMember | null;
  isSelf: boolean;
  loading: boolean;
  statusLoading: boolean;
  onSubmit: (payload: UpdateStaffPayload) => void;
  onDeactivate: (member: StaffMember) => void;
  onRestore: (member: StaffMember) => void;
}

/**
 * Модальное окно редактирования сотрудника CRM и управления ролью с защитой собственного аккаунта.
 */
export function StaffEditModal({
  open,
  onOpenChange,
  member,
  isSelf,
  loading,
  statusLoading,
  onSubmit,
  onDeactivate,
  onRestore,
}: StaffEditModalProps) {
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [phoneDigits, setPhoneDigits] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<EmployeeRole>("manager");
  const [hireDate, setHireDate] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && member) {
      setLastName(member.last_name);
      setFirstName(member.first_name);
      setMiddleName(member.middle_name);
      setPhoneDigits(extractPhoneDigits(member.phone) ?? "");
      setEmail(member.email ?? "");
      setRole(member.role);
      setHireDate(member.hire_date ?? "");
      setBirthDate(member.birth_date ?? "");
      setFormError(null);
    }
  }, [open, member]);

  if (!member) return null;

  const roleChanged = role !== member.role;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!lastName.trim() || !firstName.trim()) {
      setFormError("Укажите фамилию и имя сотрудника.");
      return;
    }
    if (phoneDigits.length !== 10) {
      setFormError("Введите корректный 10-значный номер телефона.");
      return;
    }
    if (!email.trim()) {
      setFormError("Укажите email сотрудника.");
      return;
    }

    onSubmit({
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      phone: normalizePhone(phoneDigits) ?? "",
      email: email.trim().toLowerCase(),
      role,
      hire_date: hireDate || null,
      birth_date: birthDate || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-[640px] max-w-[95vw] overflow-y-auto rounded-[16px] border border-[#e8e3db] bg-white p-[24px] shadow-[0px_10px_28px_0px_#141a1f1a]"
      >
        <div className="flex items-start justify-between border-b border-[#ebe8de] pb-[12px]">
          <div>
            <h2 className="text-[18px] font-semibold text-[#1c242e]">
              Редактировать сотрудника
            </h2>
            <p className="mt-[2px] text-[13px] text-[#737a87]">
              {member.full_name}
              {isSelf ? " • Ваш аккаунт" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1 text-[#737a87] hover:bg-[#f6f4ef] hover:text-[#1c242e]"
            aria-label="Закрыть"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-[18px] flex flex-col gap-[16px]">
          {formError && (
            <div className="rounded-[8px] border border-[#f5c6cb] bg-[#fdf2f2] px-3 py-2 text-[13px] text-[#c0392b]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Фамилия *
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              />
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Имя *
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Отчество
              </label>
              <input
                type="text"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c]"
              />
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Телефон *
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.phone} alt="" className="size-5 shrink-0" />
                <span className="text-[14px] text-[#4a5568]">+7</span>
                <span className="h-[20px] w-px bg-[#d9d5ca]" />
                <input
                  type="tel"
                  value={formatPhoneMask(phoneDigits)}
                  onChange={(e) =>
                    setPhoneDigits(extractPhoneDigits(e.target.value) ?? "")
                  }
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Email *
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.email} alt="" className="size-5 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none"
                />
              </div>
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Роль *
              </label>
              <select
                value={role}
                disabled={isSelf}
                onChange={(e) => setRole(e.target.value as EmployeeRole)}
                className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none focus:border-[#2d5a4c] disabled:cursor-not-allowed disabled:bg-[#f6f4ef] disabled:text-[#737a87]"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Дата найма
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.inputDate} alt="" className="size-5 shrink-0" />
                <input
                  type="date"
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none"
                />
              </div>
            </div>
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium text-[#4a5568]">
                Дата рождения
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.inputDate} alt="" className="size-5 shrink-0" />
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none"
                />
              </div>
            </div>
          </div>

          {isSelf ? (
            <div className="flex items-center gap-[10px] rounded-[10px] border border-[#fde68a] bg-[#fffbeb] px-[14px] py-[10px]">
              <img src={figmaIcons.alert} alt="" className="size-[18px] shrink-0" />
              <p className="text-[12px] text-[#92400e]">
                Нельзя изменить собственную роль или деактивировать свой аккаунт.
              </p>
            </div>
          ) : roleChanged ? (
            <div className="flex items-center gap-[10px] rounded-[10px] border border-[#bfdbfe] bg-[#eff6ff] px-[14px] py-[10px]">
              <img src={figmaIcons.alert} alt="" className="size-[18px] shrink-0" />
              <p className="text-[12px] text-[#1e40af]">
                Изменение роли сразу обновит доступные разделы и права пользователя в CRM.
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-[24px] flex flex-wrap items-center justify-between gap-[10px]">
          <div>
            {member.account_status === "deactivated" ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={statusLoading}
                onClick={() => onRestore(member)}
              >
                Восстановить доступ
              </Button>
            ) : (
              <Button
                type="button"
                variant="danger"
                size="md"
                disabled={isSelf}
                loading={statusLoading}
                onClick={() => onDeactivate(member)}
              >
                Деактивировать доступ
              </Button>
            )}
          </div>

          <div className="flex items-center gap-[10px]">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button type="submit" variant="primary" size="md" loading={loading}>
              Сохранить изменения
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
