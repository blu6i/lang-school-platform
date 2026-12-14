import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Button,
  ConfirmDialog,
  Input,
  PropertyItem,
  revokeMyPdn,
  StatusBadge,
  useAuth,
} from "@lang-school/shared";

/** Страница профиля текущего пользователя в личном кабинете ученика. */
export function ProfilePage() {
  const { user, logout } = useAuth();
  const [revokeConfirmOpen, setRevokeConfirmOpen] = React.useState(false);
  const [revokeFeedback, setRevokeFeedback] = React.useState<string | null>(null);
  const [revokeError, setRevokeError] = React.useState<string | null>(null);

  const revokePdnMutation = useMutation({
    mutationFn: () => revokeMyPdn(),
    onSuccess: async (result) => {
      setRevokeConfirmOpen(false);
      setRevokeError(null);
      if (result.anonymized) {
        await logout();
        return;
      }
      setRevokeFeedback(
        "Согласие на обработку ПДн, рассылку и публикацию ФИО отозвано. Основные данные сохраняются на время действия договора об образовании.",
      );
    },
    onError: () => {
      setRevokeConfirmOpen(false);
      setRevokeError("Не удалось отозвать согласие. Попробуйте позже.");
    },
  });

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Профиль
      </h2>
      {user ? (
        <>
          <div className="grid max-w-2xl grid-cols-1 gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6 sm:grid-cols-2">
            <Input
              label="Логин"
              fieldType="login"
              value={user.username ?? ""}
              locked
              readOnly
            />
            <Input
              label="Email"
              fieldType="email"
              value={user.email ?? ""}
              locked
              readOnly
            />
            <div className="sm:col-span-2">
              <PropertyItem label="Роль">
                <StatusBadge status="active" label={user.role} />
              </PropertyItem>
            </div>
          </div>

          <div className="max-w-2xl space-y-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
            <h3 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
              Управление персональными данными (152-ФЗ)
            </h3>
            <p className="text-[13px] leading-5 text-[var(--text-secondary,#4a5568)]">
              Вы можете отозвать согласие на обработку персональных данных. При действующем договоре об образовании необходимые для обучения данные сохраняются до его завершения, а согласия на рассылку и публикацию ФИО в сертификатах отзываются сразу. Если активного договора нет, профиль будет обезличен и переведён в архив.
            </p>
            {revokeFeedback && (
              <p className="rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2 text-[13px] text-[#166534]">
                {revokeFeedback}
              </p>
            )}
            {revokeError && (
              <p className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[13px] text-[#991b1b]">
                {revokeError}
              </p>
            )}
            <div>
              <Button
                variant="danger"
                size="sm"
                loading={revokePdnMutation.isPending}
                onClick={() => setRevokeConfirmOpen(true)}
              >
                Отозвать согласие на обработку ПДн
              </Button>
            </div>
          </div>

          <ConfirmDialog
            open={revokeConfirmOpen}
            onOpenChange={setRevokeConfirmOpen}
            title="Отозвать согласие на обработку ПДн?"
            description="Согласие на обработку ПДн, маркетинговые рассылки и публикацию ФИО при проверке сертификатов по QR-коду будет отозвано."
            warningTitle="Последствия отзыва"
            warningDescription="Если у вас нет действующего договора об образовании, профиль будет обезличен, сессия завершится, а восстановление по email будет доступно в течение 180 дней."
            confirmLabel="Отозвать согласие"
            confirmVariant="danger"
            loading={revokePdnMutation.isPending}
            onConfirm={() => revokePdnMutation.mutate()}
          />
        </>
      ) : (
        <p className="text-sm text-[var(--text-secondary,#4a5568)]">
          Войдите в систему для просмотра профиля.
        </p>
      )}
    </section>
  );
}
