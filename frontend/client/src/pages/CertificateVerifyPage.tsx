import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { Link } from "react-router-dom";
import { formatIsoDateRu, verifyCertificate } from "@lang-school/shared";

/** Пропсы публичной страницы проверки подлинности сертификата по QR-коду. */
export interface CertificateVerifyPageProps {
  token: string;
}

/**
 * Публичная страница лендинга для проверки подлинности сертификата по токену QR-кода.
 * Закрыта от индексации поисковиками и не передаёт Referrer во внешние ссылки.
 *
 * @param props Параметры страницы с токеном верификации из URL.
 */
export function CertificateVerifyPage({ token }: CertificateVerifyPageProps) {
  React.useEffect(() => {
    const robotsMeta = document.createElement("meta");
    robotsMeta.name = "robots";
    robotsMeta.content = "noindex, nofollow, noarchive";

    const referrerMeta = document.createElement("meta");
    referrerMeta.name = "referrer";
    referrerMeta.content = "no-referrer";

    document.head.appendChild(robotsMeta);
    document.head.appendChild(referrerMeta);
    return () => {
      robotsMeta.remove();
      referrerMeta.remove();
    };
  }, []);

  const verifyQuery = useQuery({
    queryKey: ["public", "certificate-verify", token],
    queryFn: () => verifyCertificate(token),
    enabled: Boolean(token),
    retry: false,
  });

  const cert = verifyQuery.data;
  const isRevoked = cert?.status === "revoked";
  const requisites = cert?.school_requisites;

  return (
    <div className="min-h-screen bg-[var(--surface-canvas,#f6f4ef)] px-4 py-12 font-['Inter',sans-serif] text-[var(--text-primary,#1a202c)]">
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <header className="flex items-center justify-between">
          <Link
            to="/"
            className="text-[16px] font-semibold text-[var(--brand-primary,#2d5a4c)] hover:underline"
          >
            ← На главную
          </Link>
          <span className="text-[13px] text-[var(--text-muted,#718096)]">
            Реестр цифровых сертификатов
          </span>
        </header>

        {verifyQuery.isLoading ? (
          <div className="rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-10 text-center text-[15px] text-[var(--text-secondary,#4a5568)]">
            Проверка подлинности сертификата...
          </div>
        ) : verifyQuery.isError || !cert ? (
          <div className="flex flex-col items-center gap-4 rounded-[16px] border border-[#fed7d7] bg-[var(--surface-card-base,white)] p-10 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-[#fff5f5] text-[#c53030]">
              <ShieldAlert className="size-7" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className="text-[20px] font-bold text-[var(--text-primary,#1a202c)]">
                Сертификат не найден
              </h1>
              <p className="text-[14px] text-[var(--text-secondary,#4a5568)]">
                Проверьте корректность QR-кода или ссылки. Запись с таким идентификатором отсутствует в реестре школы.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-6 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle,#ebe8df)] pb-5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex size-12 items-center justify-center rounded-full ${
                      isRevoked
                        ? "bg-[#fff5f5] text-[#c53030]"
                        : "bg-[#e6f4ea] text-[#2d5a4c]"
                    }`}
                  >
                    {isRevoked ? (
                      <AlertCircle className="size-6" />
                    ) : (
                      <CheckCircle2 className="size-6" />
                    )}
                  </div>
                  <div>
                    <p className="text-[13px] text-[var(--text-muted,#718096)]">
                      {requisites?.full_name ||
                        cert.school_full_name ||
                        cert.school_short_name ||
                        "Языковая школа"}
                    </p>
                    <h1 className="text-[20px] font-bold text-[var(--text-primary,#1a202c)]">
                      {isRevoked
                        ? `Сертификат № ${cert.certificate_number} аннулирован`
                        : `Сертификат № ${cert.certificate_number} действителен`}
                    </h1>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-hover,#f7f5ef)] px-3 py-1 text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                  <Award className="size-4 text-[var(--brand-primary,#2d5a4c)]" />
                  {cert.certificate_number}
                </span>
              </div>

              {isRevoked && (
                <div className="rounded-[10px] border border-[#fed7d7] bg-[#fff5f5] px-4 py-3 text-[13px] text-[#c53030]">
                  Документ признан недействительным{" "}
                  {cert.revoked_at ? `(${formatIsoDateRu(cert.revoked_at)})` : ""}. Причина:{" "}
                  {cert.revoke_reason || "Не указана"}.
                </div>
              )}

              {cert.is_personal_data_hidden ? (
                <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3 text-[13px] text-[var(--text-secondary,#4a5568)]">
                  <Lock className="mt-0.5 size-4 shrink-0 text-[var(--text-muted,#718096)]" />
                  <span>
                    Персональные данные владельца скрыты в соответствии с настройками конфиденциальности.
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Выдан слушателю
                  </span>
                  <span className="text-[17px] font-semibold text-[var(--text-primary,#1a202c)]">
                    {cert.student_full_name}
                  </span>
                </div>
              )}

              <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <dt className="text-[12px] text-[var(--text-muted,#718096)]">
                    Курс
                  </dt>
                  <dd className="text-[15px] font-medium text-[var(--text-primary,#1a202c)]">
                    {cert.study_plan_name}
                  </dd>
                </div>

                <div className="flex flex-col gap-1">
                  <dt className="text-[12px] text-[var(--text-muted,#718096)]">Язык</dt>
                  <dd className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {cert.language_name || "—"}
                  </dd>
                </div>

                <div className="flex flex-col gap-1">
                  <dt className="text-[12px] text-[var(--text-muted,#718096)]">
                    Достигнутый уровень
                  </dt>
                  <dd className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {cert.level_name || "—"}
                  </dd>
                </div>

                <div className="flex flex-col gap-1">
                  <dt className="text-[12px] text-[var(--text-muted,#718096)]">
                    Дата выдачи
                  </dt>
                  <dd className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    <Calendar className="size-3.5 text-[var(--text-muted,#718096)]" />
                    {formatIsoDateRu(cert.issued_at)}
                  </dd>
                </div>
              </dl>
            </div>

            {requisites &&
              (requisites.full_name ||
                requisites.address ||
                requisites.postal_code ||
                requisites.contacts.length > 0) && (
                <div className="flex flex-col gap-3 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                    <Building2 className="size-4 text-[var(--brand-primary,#2d5a4c)]" />
                    <span>Реквизиты организации</span>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 text-[13px] sm:grid-cols-2">
                    {requisites.full_name && (
                      <div className="sm:col-span-2">
                        <dt className="text-[12px] text-[var(--text-muted,#718096)]">
                          Полное наименование
                        </dt>
                        <dd className="font-medium text-[var(--text-primary,#1a202c)]">
                          {requisites.full_name}
                        </dd>
                      </div>
                    )}
                    {(requisites.postal_code || requisites.address) && (
                      <div className="sm:col-span-2">
                        <dt className="text-[12px] text-[var(--text-muted,#718096)]">
                          Адрес
                        </dt>
                        <dd className="font-medium text-[var(--text-primary,#1a202c)]">
                          {[requisites.postal_code, requisites.address]
                            .filter(Boolean)
                            .join(", ")}
                        </dd>
                      </div>
                    )}
                    {requisites.contacts.map((contact, idx) => (
                      <div key={`${contact.type}-${idx}`}>
                        <dt className="text-[12px] text-[var(--text-muted,#718096)]">
                          {contact.type}
                        </dt>
                        <dd className="font-medium text-[var(--text-primary,#1a202c)]">
                          {contact.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
          </>
        )}
      </div>
    </div>
  );
}
