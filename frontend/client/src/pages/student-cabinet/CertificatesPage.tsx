import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Award, Calendar, Check, Download, Eye } from "lucide-react";
import {
  Button,
  type Certificate,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  downloadCertificatePdf,
  extractApiError,
  formatIsoDateRu,
  getCertificates,
  previewCertificatePng,
  useToast,
} from "@lang-school/shared";

/** Страница «Мои сертификаты» в личном кабинете ученика и родителя. */
export function CertificatesPage() {
  const toast = useToast();
  const [downloadingId, setDownloadingId] = React.useState<number | null>(null);
  const [previewCert, setPreviewCert] = React.useState<Certificate | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);

  React.useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const certificatesQuery = useQuery({
    queryKey: ["client-portal", "certificates"],
    queryFn: getCertificates,
  });

  const handleOpenPreview = async (cert: Certificate) => {
    setPreviewCert(cert);
    setIsPreviewLoading(true);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    try {
      const blob = await previewCertificatePng(cert.id);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
    } catch (err: unknown) {
      toast.error(
        extractApiError(err, "Не удалось загрузить предпросмотр сертификата."),
      );
      setPreviewCert(null);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleClosePreview = () => {
    setPreviewCert(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const handleDownloadPdf = async (cert: Certificate) => {
    if (cert.status === "revoked" || downloadingId === cert.id) return;
    setDownloadingId(cert.id);
    try {
      const blob = await downloadCertificatePdf(cert.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${cert.certificate_number}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      toast.error(extractApiError(err, "Не удалось скачать PDF сертификата."));
    } finally {
      setDownloadingId(null);
    }
  };

  const certificates = certificatesQuery.data ?? [];

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Мои сертификаты ({certificates.length})
      </h2>

      {certificatesQuery.isLoading ? (
        <div className="rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-10 text-center text-[14px] text-[var(--text-secondary,#4a5568)]">
          Загрузка сертификатов...
        </div>
      ) : certificates.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-14 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-[var(--surface-hover,#f7f5ef)] text-[var(--text-secondary,#4a5568)]">
            <Award className="size-5" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
              Сертификаты ещё не выданы
            </p>
            <p className="text-[13px] text-[var(--text-muted,#718096)]">
              Цифровые сертификаты формируются после окончания курса.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {certificates.map((cert) => {
            const isRevoked = cert.status === "revoked";
            const levelText =
              [cert.level_code, cert.level_name].filter(Boolean).join(" · ") || "—";

            return (
              <div
                key={cert.id}
                className="flex flex-col gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Award className="size-4 text-[var(--brand-primary,#2d5a4c)]" />
                    <span className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
                      {cert.certificate_number}
                    </span>

                    {isRevoked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fff5f5] px-2.5 py-0.5 text-[12px] font-medium text-[#c53030]">
                        <AlertCircle className="size-3.5" />
                        Аннулирован
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f4ea] px-2.5 py-0.5 text-[12px] font-medium text-[#2d5a4c]">
                        <Check className="size-3.5" />
                        Действителен
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleOpenPreview(cert)}
                    >
                      <Eye className="mr-1.5 size-4" />
                      Предпросмотр
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isRevoked || downloadingId === cert.id}
                      onClick={() => void handleDownloadPdf(cert)}
                    >
                      <Download className="mr-1.5 size-4" />
                      {downloadingId === cert.id ? "Загрузка..." : "Скачать PDF"}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      Ученик
                    </span>
                    <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                      {cert.student_full_name}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      Образовательная программа
                    </span>
                    <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                      {cert.study_plan_name}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      Достигнутый уровень
                    </span>
                    <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                      {levelText}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      Дата выдачи
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                      <Calendar className="size-3.5 text-[var(--text-muted,#718096)]" />
                      {formatIsoDateRu(cert.issued_at)}
                    </span>
                  </div>
                </div>

                {isRevoked && (
                  <div className="rounded-[8px] border border-[#fed7d7] bg-[#fff5f5] px-3.5 py-2 text-[13px] text-[#c53030]">
                    Аннулирован {cert.revoked_at ? formatIsoDateRu(cert.revoked_at) : "—"} · Причина:{" "}
                    {cert.revoke_reason || "Не указана"}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(previewCert)}
        onOpenChange={(open) => {
          if (!open) handleClosePreview();
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              Сертификат {previewCert?.certificate_number}
            </DialogTitle>
          </DialogHeader>

          <div className="flex min-h-[320px] items-center justify-center rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-hover,#f7f5ef)] p-3">
            {isPreviewLoading ? (
              <span className="text-[14px] text-[var(--text-secondary,#4a5568)]">
                Загрузка изображения...
              </span>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt={`Сертификат ${previewCert?.certificate_number ?? ""}`}
                className="max-h-[70vh] w-auto rounded-[6px] object-contain shadow-sm"
              />
            ) : null}
          </div>

          <DialogFooter>
            {previewCert && previewCert.status === "issued" && (
              <Button
                onClick={() => void handleDownloadPdf(previewCert)}
                disabled={downloadingId === previewCert.id}
              >
                <Download className="mr-1.5 size-4" />
                {downloadingId === previewCert.id ? "Загрузка..." : "Скачать PDF"}
              </Button>
            )}
            <Button variant="outline" onClick={handleClosePreview}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
