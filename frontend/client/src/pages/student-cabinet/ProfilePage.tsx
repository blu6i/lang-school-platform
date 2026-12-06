import { Input, PropertyItem, StatusBadge, useAuth } from "@lang-school/shared";

/** Страница профиля текущего пользователя в личном кабинете ученика. */
export function ProfilePage() {
  const { user } = useAuth();

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Профиль
      </h2>
      {user ? (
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
      ) : (
        <p className="text-sm text-[var(--text-secondary,#4a5568)]">
          Войдите в систему для просмотра профиля.
        </p>
      )}
    </section>
  );
}
