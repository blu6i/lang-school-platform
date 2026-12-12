import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Award,
  Calendar,
  Check,
  ChevronDown,
  Download,
  Eye,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  AnchoredDropdown,
  Button,
  type Certificate,
  Checkbox,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  downloadCertificatePdf,
  extractApiError,
  formatIsoDateRu,
  getClientCertificates,
  Input,
  previewCertificatePng,
  revokeCertificate,
  updateClient,
  useAuth,
  useToast,
} from "@lang-school/shared";

/** Пропсы вкладки цифровых сертификатов в карточке клиента. */
export interface ClientCertificatesTabProps {
  clientId: number;
  initialGroupId?: number;
  allowCertificatePublicName?: boolean;
}

/**
 * Отображает список цифровых сертификатов клиента, предпросмотр PNG,
 * скачивание PDF и отзыв действительного сертификата руководителем.
 *
 * @param props Параметры вкладки с идентификатором клиента и необязательным фильтром группы.
 */
export function ClientCertificatesTab({
  clientId,
  initialGroupId,
  allowCertificatePublicName = false,
}: ClientCertificatesTabProps) {
  const { hasRole } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const isDirector = hasRole("admin");

  const [groupFilterId, setGroupFilterId] = React.useState<number | undefined>(
    initialGroupId,
  );
  const [downloadingId, setDownloadingId] = React.useState<number | null>(null);
  const [previewCert, setPreviewCert] = React.useState<Certificate | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = React.useState(false);
  const [downloadMenu, setDownloadMenu] = React.useState<{
    cert: Certificate;
    anchorEl: HTMLElement;
  } | null>(null);

  const [revokeTarget, setRevokeTarget] = React.useState<Certificate | null>(null);
  const [revokeReason, setRevokeReason] = React.useState("");

  React.useEffect(() => {
    setGroupFilterId(initialGroupId);
  }, [initialGroupId]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const certificatesQuery = useQuery({
    queryKey: ["clients", clientId, "certificates", groupFilterId ?? "all"],
    queryFn: () => getClientCertificates(clientId, groupFilterId),
    enabled: Number.isFinite(clientId) && clientId > 0,
  });

  const revokeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      revokeCertificate(id, reason),
    onSuccess: (updated) => {
      toast.success(`Сертификат ${updated.certificate_number} аннулирован.`);
      setRevokeTarget(null);
      setRevokeReason("");
      if (previewCert?.id === updated.id) {
        setPreviewCert(updated);
      }
      void queryClient.invalidateQueries({
        queryKey: ["clients", clientId, "certificates"],
      });
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось аннулировать сертификат."));
    },
  });

  const privacyMutation = useMutation({
    mutationFn: (allowed: boolean) =>
      updateClient(clientId, { allow_certificate_public_name: allowed }),
    onSuccess: () => {
      toast.success("Настройка отображения ФИО при проверке по QR-коду обновлена.");
      void queryClient.invalidateQueries({ queryKey: ["users", "client", clientId] });
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось обновить настройку приватности."));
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

  const handleDownloadPdf = async (cert: Certificate, unsigned = false) => {
    if (cert.status === "revoked" || downloadingId === cert.id) return;
    setDownloadingId(cert.id);
    setDownloadMenu(null);
    try {
      const blob = await downloadCertificatePdf(cert.id, { unsigned });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = unsigned
        ? `${cert.certificate_number}-unsigned.pdf`
        : `${cert.certificate_number}.pdf`;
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[18px] font-bold text-[var(--text-primary,#1a202c)]">
          Цифровые сертификаты об окончании курсов ({certificates.length})
        </h2>

        {groupFilterId !== undefined && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setGroupFilterId(undefined)}
          >
            <X className="mr-1.5 size-3.5" />
            Показать все группы
          </Button>
        )}
      </div>

      <div className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-4 py-3">
        <Checkbox
          checked={allowCertificatePublicName}
          disabled={privacyMutation.isPending}
          onCheckedChange={(checked) => privacyMutation.mutate(Boolean(checked))}
          label="Разрешить проверку сертификата по QR-коду с отображением ФИО ученика"
        />
        <p className="mt-1 pl-6 text-[12px] text-[var(--text-muted,#718096)]">
          По умолчанию выключено. Без согласия страница проверки показывает только статус, курс, дату выдачи и реквизиты школы.
        </p>
      </div>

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
            const groupLabel = cert.group_code || cert.group_name;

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
                      onClick={(e) => {
                        setDownloadMenu({
                          cert,
                          anchorEl: e.currentTarget,
                        });
                      }}
                    >
                      <Download className="mr-1.5 size-4" />
                      {downloadingId === cert.id ? "Загрузка..." : "Скачать PDF"}
                      <ChevronDown className="ml-1.5 size-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

                  <div className="flex flex-col gap-1">
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      Учебная группа
                    </span>
                    {cert.group_id && groupLabel ? (
                      <Link
                        to={`/study-groups/${cert.group_id}`}
                        className="text-[14px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
                      >
                        {groupLabel} →
                      </Link>
                    ) : (
                      <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                        —
                      </span>
                    )}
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

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {isDirector && previewCert && previewCert.status === "issued" && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setRevokeTarget(previewCert);
                    setRevokeReason("");
                  }}
                >
                  Аннулировать сертификат
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {previewCert && previewCert.status === "issued" && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => void handleDownloadPdf(previewCert, true)}
                    disabled={downloadingId === previewCert.id}
                  >
                    <Download className="mr-1.5 size-4" />
                    Без печати и подписи
                  </Button>
                  <Button
                    onClick={() => void handleDownloadPdf(previewCert, false)}
                    disabled={downloadingId === previewCert.id}
                  >
                    <Download className="mr-1.5 size-4" />
                    {downloadingId === previewCert.id ? "Загрузка..." : "Скачать PDF"}
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={handleClosePreview}>
                Закрыть
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Меню выбора варианта скачивания PDF для сотрудника */}
      <AnchoredDropdown
        open={Boolean(downloadMenu)}
        anchorEl={downloadMenu?.anchorEl ?? null}
        onClose={() => setDownloadMenu(null)}
        align="right"
      >
        {downloadMenu && (
          <div className="flex w-[260px] flex-col py-1">
            <button
              type="button"
              onClick={() => void handleDownloadPdf(downloadMenu.cert, false)}
              className="flex cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f7f5ef)]"
            >
              <Download className="size-3.5 text-[var(--brand-primary,#2d5a4c)]" />
              <span>С печатью и подписью</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf(downloadMenu.cert, true)}
              className="flex cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f7f5ef)]"
            >
              <Download className="size-3.5 text-[var(--text-secondary,#4a5568)]" />
              <span>Без печати и подписи (для печати)</span>
            </button>
          </div>
        )}
      </AnchoredDropdown>

      {/* Модальное окно подтверждения аннулирования */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Аннулировать {revokeTarget?.certificate_number}?
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <label className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
              Причина аннулирования <span className="text-[#c53030]">*</span>
            </label>
            <Input
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Например: Исправление ФИО в приказе"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Отмена
            </Button>
            <Button
              disabled={
                !revokeReason.trim() || revokeMutation.isPending || !revokeTarget
              }
              onClick={() => {
                if (revokeTarget) {
                  revokeMutation.mutate({
                    id: revokeTarget.id,
                    reason: revokeReason.trim(),
                  });
                }
              }}
            >
              {revokeMutation.isPending ? "Сохранение..." : "Аннулировать"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
