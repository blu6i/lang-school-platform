import { Button, PropertyItem, StatusBadge, useAuth } from "@lang-school/shared";

export function WelcomePage() {
  const { user, logout } = useAuth();

  const fullName =
    [user?.last_name, user?.first_name, user?.middle_name].filter(Boolean).join(" ") ||
    user?.email ||
    "Пользователь";

  return (
    <div className="mx-auto max-w-2xl rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-8 shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]">
      <h1 className="text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[var(--text-primary,#1a202c)]">
        Добро пожаловать
      </h1>
      <p className="mt-2 text-[14px] leading-[20px] text-[var(--text-secondary,#4a5568)]">
        Вы вошли в личный кабинет ученика языковой школы.
      </p>

      {user && (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PropertyItem label="ФИО" className="w-full justify-between">
            <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
              {fullName}
            </span>
          </PropertyItem>
          <PropertyItem label="Почта" className="w-full justify-between">
            <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
              {user.email}
            </span>
          </PropertyItem>
          <PropertyItem label="Телефон" className="w-full justify-between">
            <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
              {user.primary_phone || "Не указан"}
            </span>
          </PropertyItem>
          <PropertyItem label="Статус" className="w-full justify-between">
            <StatusBadge status="active" label={user.role} />
          </PropertyItem>
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <Button variant="tertiary" size="md" onClick={() => void logout()}>
          Выйти из аккаунта
        </Button>
      </div>
    </div>
  );
}
