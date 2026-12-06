import { InDevelopmentStub } from "@lang-school/shared";

/** Страница «Мои сертификаты» в личном кабинете ученика. */
export function CertificatesPage() {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Мои сертификаты
      </h2>
      <InDevelopmentStub
        title="Раздел «Мои сертификаты» в разработке"
        description="Просмотр и скачивание PDF-сертификатов о завершении курсов."
      />
    </section>
  );
}
