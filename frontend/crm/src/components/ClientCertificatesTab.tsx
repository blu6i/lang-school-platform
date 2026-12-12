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
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  AnchoredDropdown,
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
  getClientCertificates,
  IconButton,
  previewCertificatePng,
  reissueCertificate,
  revokeCertificate,
  RowActionsTrigger,
  useAuth,
  useToast,
} from "@lang-school/shared";

/** Пропсы вкладки цифровых сертификатов в карточке клиента. */
export interface ClientCertificatesTabProps {
  clientId: number;
  initialGroupId?: number;
  certificatePublicationAllowed?: boolean;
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
  certificatePublicationAllowed = false,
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
  const [actionsMenu, setActionsMenu] = React.useState<{
    cert: Certificate;
    anchorEl: HTMLElement;
  } | null>(null);

  const [actionModal, setActionModal] = React.useState<{
    mode: "revoke" | "reissue";
    cert: Certificate;
  } | null>(null);
  const [actionReason, setActionReason] = React.useState("");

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
      setActionModal(null);
      setActionReason("");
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

  const reissueMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      reissueCertificate(id, reason),
    onSuccess: (created) => {
      toast.success(`Выпущен новый сертификат ${created.certificate_number}.`);
      setActionModal(null);
      setActionReason("");
      void queryClient.invalidateQueries({
        queryKey: ["clients", clientId, "certificates"],
      });
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось перевыпустить сертификат."));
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

      <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-4 py-3 text-[13px]">
        {certificatePublicationAllowed ? (
          <>
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[var(--brand-primary,#2d5a4c)]" />
            <div className="flex flex-col gap-0.5">
              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                Отображение ФИО при проверке по QR-коду разрешено (152-ФЗ)
              </span>
              <span className="text-[12px] text-[var(--text-muted,#718096)]">
                Активно согласие клиента или законного представителя. При отзыве ПДн (152-ФЗ) публикация отключается автоматически.
              </span>
            </div>
          </>
        ) : (
          <>
            <Lock className="mt-0.5 size-4 shrink-0 text-[var(--text-muted,#718096)]" />
            <div className="flex flex-col gap-0.5">
              <span className="font-medium text-[var(--text-primary,#1a202c)]">
                Режим «Без ПДн»: ФИО скрыто при проверке по QR-коду
              </span>
              <span className="text-[12px] text-[var(--text-muted,#718096)]">
                Взрослый клиент или представитель несовершеннолетнего может подписать согласие ПЭП в личном кабинете, либо бумажное заявление во вкладке «Общие сведения и ПДн».
              </span>
            </div>
          </>
        )}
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

                  <div className="flex shrink-0 items-center gap-2">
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
                    {isDirector && !isRevoked && (
                      <RowActionsTrigger
                        onClick={(e) => {
                          e.stopPropagation();
                          setActionsMenu({
                            cert,
                            anchorEl: e.currentTarget,
                          });
                        }}
                      />
                    )}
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

      {/* Модальное окно предпросмотра сертификата (только изображение + кнопка закрытия) */}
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

      {/* Меню выбора варианта скачивания PDF для сотрудника */}
      <AnchoredDropdown
        open={Boolean(downloadMenu)}
        anchorEl={downloadMenu?.anchorEl ?? null}
        onClose={() => setDownloadMenu(null)}
        align="right"
      >
        {downloadMenu && (
          <div className="flex w-[260px] flex-col rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] py-1 shadow-[0px_8px_24px_0px_rgba(26,31,43,0.12)]">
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

      {/* Меню действий руководителя по сертификату (перевыпуск / аннулирование) */}
      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <div className="flex w-[270px] flex-col rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] py-1 shadow-[0px_8px_24px_0px_rgba(26,31,43,0.12)]">
            <button
              type="button"
              onClick={() => {
                setActionModal({ mode: "reissue", cert: actionsMenu.cert });
                setActionReason("");
                setActionsMenu(null);
              }}
              className="flex cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f7f5ef)]"
            >
              <RefreshCw className="size-3.5 text-[var(--brand-primary,#2d5a4c)]" />
              <span>Перевыпустить сертификат</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActionModal({ mode: "revoke", cert: actionsMenu.cert });
                setActionReason("");
                setActionsMenu(null);
              }}
              className="flex cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-[#c53030] hover:bg-[#fff5f5]"
            >
              <AlertCircle className="size-3.5" />
              <span>Аннулировать сертификат</span>
            </button>
          </div>
        )}
      </AnchoredDropdown>

      {/* Модальное окно перевыпуска или аннулирования с многострочным комментарием */}
      <Dialog
        open={Boolean(actionModal)}
        onOpenChange={(open) => {
          if (!open) setActionModal(null);
        }}
      >
        <DialogContent className="w-[min(700px,calc(100vw-2rem))] max-w-[700px]">
          <DialogHeader>
            <DialogTitle>
              {actionModal?.mode === "reissue"
                ? `Перевыпустить ${actionModal.cert.certificate_number}?`
                : `Аннулировать ${actionModal?.cert.certificate_number ?? ""}?`}
            </DialogTitle>
          </DialogHeader>
          <div className="mt-3 flex flex-col gap-3">
            {actionModal?.mode === "reissue" && (
              <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                Текущий сертификат будет аннулирован, а новый выпустится с актуальными данными клиента и реквизитами школы.
              </p>
            )}
            <label className="text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
              {actionModal?.mode === "reissue"
                ? "Причина перевыпуска"
                : "Причина аннулирования"}{" "}
              <span className="text-[#c53030]">*</span>
            </label>
            <textarea
              rows={3}
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder={
                actionModal?.mode === "reissue"
                  ? "Например: Исправление опечатки в ФИО или смена фамилии"
                  : "Например: Ошибочно оформленный сертификат"
              }
              className="w-full resize-y rounded-[8px] border border-[var(--border-subtle,#e2e8f0)] bg-[var(--surface-card-base,white)] px-3 py-2 text-[14px] text-[var(--text-primary,#1a202c)] outline-none placeholder:text-[var(--text-muted,#a0aec0)] focus:border-[var(--brand-primary,#2d5a4c)]"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionModal(null)}>
              Отмена
            </Button>
            <Button
              disabled={
                !actionReason.trim() ||
                revokeMutation.isPending ||
                reissueMutation.isPending ||
                !actionModal
              }
              onClick={() => {
                if (!actionModal) return;
                const reason = actionReason.trim();
                if (actionModal.mode === "reissue") {
                  reissueMutation.mutate({ id: actionModal.cert.id, reason });
                } else {
                  revokeMutation.mutate({ id: actionModal.cert.id, reason });
                }
              }}
            >
              {revokeMutation.isPending || reissueMutation.isPending
                ? "Сохранение..."
                : actionModal?.mode === "reissue"
                  ? "Перевыпустить"
                  : "Аннулировать"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
