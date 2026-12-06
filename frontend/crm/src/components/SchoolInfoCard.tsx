import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Mail,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Button,
  Input,
  updateSchoolInfo,
  useContactTypes,
  useSchoolInfo,
  useToast,
} from "@lang-school/shared";

interface ContactDraft {
  contact_type: string;
  value: string;
}

/**
 * Подбирает иконку контакта (почта или телефон) по названию типа контакта.
 *
 * @param typeName Название типа контакта.
 */
function getContactIcon(typeName: string) {
  const lower = typeName.toLowerCase();
  if (lower.includes("почт") || lower.includes("mail")) {
    return <Mail className="size-[15px] shrink-0 text-[var(--text-muted,#718096)]" />;
  }
  return <Phone className="size-[15px] shrink-0 text-[var(--text-muted,#718096)]" />;
}

/**
 * Карточка просмотра и редактирования реквизитов и контактов языковой школы.
 */
export function SchoolInfoCard() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const schoolQuery = useSchoolInfo();
  const contactTypesQuery = useContactTypes();

  const [collapsed, setCollapsed] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);

  const [fullName, setFullName] = React.useState("");
  const [shortName, setShortName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [postalCode, setPostalCode] = React.useState("");
  const [contacts, setContacts] = React.useState<ContactDraft[]>([]);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const syncFromData = React.useCallback(() => {
    const d = schoolQuery.data;
    if (!d) return;
    setFullName(d.full_name ?? "");
    setShortName(d.short_name ?? "");
    setAddress(d.address ?? "");
    setPostalCode(d.postal_code ?? "");
    setContacts(
      (d.contacts ?? []).map((c) => ({
        contact_type: String(c.contact_type),
        value: c.value,
      })),
    );
    setErrorMsg(null);
  }, [schoolQuery.data]);

  React.useEffect(() => {
    if (!isEditing) {
      syncFromData();
    }
  }, [isEditing, syncFromData]);

  const saveMutation = useMutation({
    mutationFn: updateSchoolInfo,
    onSuccess: () => {
      toast.success("Информация о школе сохранена.");
      setIsEditing(false);
      void queryClient.invalidateQueries({
        queryKey: ["dictionaries", "school-info"],
      });
    },
    onError: () => {
      toast.error("Не удалось сохранить информацию о школе.");
    },
  });

  const handleStartEdit = () => {
    syncFromData();
    setCollapsed(false);
    setIsEditing(true);
  };

  const handleAddContact = () => {
    const defaultType = contactTypesQuery.data?.[0]?.id;
    setContacts((prev) => [
      ...prev,
      {
        contact_type: defaultType ? String(defaultType) : "",
        value: "",
      },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (
      !fullName.trim() ||
      !shortName.trim() ||
      !address.trim() ||
      !postalCode.trim()
    ) {
      setErrorMsg("Заполните все обязательные поля информации о школе.");
      return;
    }

    const preparedContacts = contacts
      .filter((c) => c.contact_type && c.value.trim())
      .map((c, idx) => ({
        contact_type: Number(c.contact_type),
        value: c.value.trim(),
        order: idx,
      }));

    saveMutation.mutate({
      full_name: fullName.trim(),
      short_name: shortName.trim(),
      address: address.trim(),
      postal_code: postalCode.trim(),
      contacts: preparedContacts,
    });
  };

  const school = schoolQuery.data;
  const contactTypeOptions = (contactTypesQuery.data ?? []).map((ct) => ({
    value: String(ct.id),
    label: ct.name,
  }));

  return (
    <div className="flex flex-col gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
          Информация о школе
        </h2>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isEditing || schoolQuery.isLoading}
            onClick={handleStartEdit}
            leadingIcon={<Edit3 className="size-3.5" />}
          >
            Редактировать
          </Button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[6px] px-1.5 py-1 text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors hover:bg-[var(--surface-card-subtle,#faf9f5)] hover:text-[var(--text-primary,#1a202c)]"
          >
            {collapsed ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronUp className="size-3.5" />
            )}
            <span>{collapsed ? "Развернуть" : "Свернуть"}</span>
          </button>
        </div>
      </div>

      {!collapsed &&
        (schoolQuery.isLoading ? (
          <p className="text-[13px] text-[var(--text-muted,#718096)]">
            Загрузка информации о школе...
          </p>
        ) : isEditing ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Полное название школы"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="ЧУДО «Языковая школа Лингва»"
              />
              <Input
                label="Краткое название школы"
                required
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="Школа Лингва"
              />
            </div>

            <div className="flex flex-col gap-4 md:flex-row">
              <div className="min-w-0 flex-1">
                <Input
                  label="Адрес школы"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="г. Москва, ул. Пушкина, д. 10, стр. 2"
                />
              </div>
              <div className="w-full shrink-0 md:w-[220px]">
                <Input
                  label="Индекс почты"
                  required
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="123456"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--text-primary,#1a202c)]">
                  Контакты школы
                </span>
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
                >
                  <Plus className="size-3.5" />
                  Добавить контакт
                </button>
              </div>

              {contacts.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted,#718096)]">
                  Контакты не добавлены. Нажмите «Добавить контакт».
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {contacts.map((contact, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-3 sm:flex-row sm:items-end"
                    >
                      <div className="min-w-0 flex-1">
                        <Input
                          label="Тип контакта"
                          fieldType="select"
                          value={contact.contact_type}
                          onChange={(e) => {
                            const val = e.target.value;
                            setContacts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, contact_type: val } : item,
                              ),
                            );
                          }}
                          options={contactTypeOptions}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Input
                          label="Данные контакта"
                          value={contact.value}
                          onChange={(e) => {
                            const val = e.target.value;
                            setContacts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, value: val } : item,
                              ),
                            );
                          }}
                          placeholder="+7 (495) 123-45-67"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label="Удалить контакт"
                        onClick={() =>
                          setContacts((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="inline-flex h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-input,#d9d5ca)] bg-white px-2.5 text-[var(--status-canceled-fg,#c0392b)] hover:bg-[var(--status-canceled-bg,#fdf0ed)]"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => {
                  syncFromData();
                  setIsEditing(false);
                }}
              >
                Отмена
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={saveMutation.isPending}
              >
                Сохранить
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Полное название школы
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {school?.full_name || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Краткое название школы
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {school?.short_name || "—"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Адрес школы
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {school?.address || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Индекс почты
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {school?.postal_code || "—"}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3">
              <span className="text-[12px] font-semibold text-[var(--text-secondary,#4a5568)]">
                Контакты школы
              </span>
              {!school?.contacts || school.contacts.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted,#718096)]">
                  Контакты не указаны.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  {school.contacts.map((c, idx) => {
                    const typeName = c.contact_type_name || "Контакт";
                    return (
                      <div
                        key={c.id ?? idx}
                        className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary,#1a202c)]"
                      >
                        {getContactIcon(typeName)}
                        <span>
                          {typeName}: {c.value}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}
    </div>
  );
}
