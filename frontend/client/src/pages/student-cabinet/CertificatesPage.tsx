import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  Calendar,
  Check,
  Download,
  Eye,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";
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
  getMyCertificatePublication,
  IconButton,
  Input,
  type MyCertificatePublicationSubject,
  previewCertificatePng,
  updateMyCertificatePublication,
  useToast,
} from "@lang-school/shared";

/** Страница «Мои сертификаты» в личном кабинете ученика и родителя. */
export function CertificatesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [downloadingId, setDownloadingId] = React.useState<number | null>(null);
  const [previewCert, setPreviewCert] = React.useState<Certificate | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);

  const [pepModalSubject, setPepModalSubject] =
    React.useState<MyCertificatePublicationSubject | null>(null);
  const [pepCode, setPepCode] = React.useState("");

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

  const publicationQuery = useQuery({
    queryKey: ["client-portal", "certificate-publication"],
    queryFn: getMyCertificatePublication,
  });

  const publicationMutation = useMutation({
    mutationFn: updateMyCertificatePublication,
    onSuccess: (_data, vars) => {
      toast.success(
        vars.enabled
          ? "Согласие на публикацию ФИО по QR-коду подписано ПЭП."
          : "Согласие на публикацию ФИО по QR-коду отозвано.",
      );
      setPepModalSubject(null);
      setPepCode("");
      void queryClient.invalidateQueries({
        queryKey: ["client-portal", "certificate-publication"],
      });
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось обновить согласие ПЭП."));
    },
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
  const subjects = publicationQuery.data ?? [];

  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Мои сертификаты ({certificates.length})
      </h2>

      {/* Управление согласием 152-ФЗ (ПЭП) на отображение ФИО при проверке по QR-коду */}
      {subjects.length > 0 && (
        <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-5">
          <div className="flex flex-col gap-1">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
              Публикация ФИО при проверке сертификата по QR-коду (152-ФЗ)
            </h3>
            <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
              По умолчанию ФИО скрыто. Разрешение оформляется отдельно простой электронной подписью (ПЭП) взрослым учеником или законным представителем несовершеннолетнего и действует, пока активно согласие на обработку ПДн.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {subjects.map((subj) => (
              <div
                key={subj.client_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3"
              >
                <div className="flex items-center gap-2.5">
                  {subj.can_show_public_name ? (
                    <ShieldCheck className="size-4 shrink-0 text-[var(--brand-primary,#2d5a4c)]" />
                  ) : (
                    <Lock className="size-4 shrink-0 text-[var(--text-muted,#718096)]" />
                  )}
                  <div className="flex flex-col">
                    <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                      {subj.full_name}
                      {subj.is_minor ? " (несовершеннолетний)" : ""}
                    </span>
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      {!subj.pdn_confirmed
                        ? "Сначала требуется согласие на обработку ПДн (152-ФЗ)"
                        : subj.can_show_public_name
                          ? `Отображение ФИО разрешено (${subj.sign_method === "sms_code" ? "ПЭП" : "бумажное заявление"})`
                          : "Режим «Без ПДн»: ФИО скрыто при проверке QR-кода"}
                    </span>
                  </div>
                </div>

                {subj.pdn_confirmed && (
                  subj.certificate_publication_confirmed ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={publicationMutation.isPending}
                      onClick={() =>
                        publicationMutation.mutate({
                          subject_client_id: subj.client_id,
                          enabled: false,
                        })
                      }
                    >
                      Отозвать согласие
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setPepModalSubject(subj);
                        setPepCode("");
                      }}
                    >
                      Подписать ПЭП
                    </Button>
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      )}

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
            const levelText = cert.level_name || "—";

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

      {/* Модальное окно предпросмотра сертификата */}
      <Dialog
        open={Boolean(previewCert)}
        onOpenChange={(open) => {
          if (!open) handleClosePreview();
        }}
      >
        <DialogContent className="max-w-4xl border-0 bg-transparent p-0 shadow-none">
          <div className="relative flex min-h-[240px] items-center justify-center">
            <IconButton
              variant="ghost"
              size="sm"
              aria-label="Закрыть предпросмотр"
              onClick={handleClosePreview}
              className="absolute top-2 right-2 z-10 bg-black/40 text-white hover:bg-black/60 hover:text-white"
              icon={<X className="size-4" />}
            />
            {isPreviewLoading ? (
              <span className="rounded-[8px] bg-black/60 px-4 py-2 text-[14px] text-white">
                Загрузка изображения...
              </span>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt={`Сертификат ${previewCert?.certificate_number ?? ""}`}
                className="max-h-[85vh] w-auto rounded-[6px] object-contain"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* Модальное окно подтверждения ПЭП */}
      <Dialog
        open={Boolean(pepModalSubject)}
        onOpenChange={(open) => {
          if (!open) setPepModalSubject(null);
        }}
      >
        <DialogContent className="w-[min(540px,calc(100vw-2rem))] max-w-[540px]">
          <DialogHeader>
            <DialogTitle>
              Подписание согласия ПЭП (63-ФЗ / 152-ФЗ)
            </DialogTitle>
          </DialogHeader>
          <div className="mt-3 flex flex-col gap-3">
            <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
              Вы подтверждаете согласие на отображение ФИО ({pepModalSubject?.full_name}) при проверке сертификата по QR-коду.
            </p>
            <Input
              label="Код подтверждения ПЭП (4–6 цифр)"
              required
              value={pepCode}
              onChange={(e) => setPepCode(e.target.value)}
              placeholder="Например: 1234"
            />
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setPepModalSubject(null)}>
              Отмена
            </Button>
            <Button
              disabled={
                !/^\d{4,6}$/.test(pepCode.trim()) || publicationMutation.isPending || !pepModalSubject
              }
              onClick={() => {
                if (!pepModalSubject) return;
                publicationMutation.mutate({
                  subject_client_id: pepModalSubject.client_id,
                  enabled: true,
                  pep_code: pepCode.trim(),
                });
              }}
            >
              {publicationMutation.isPending ? "Подписание..." : "Подписать ПЭП"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
