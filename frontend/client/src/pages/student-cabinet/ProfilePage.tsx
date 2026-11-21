import { useAuth } from "@lang-school/shared";

export function ProfilePage() {
  const { user } = useAuth();

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Профиль</h2>
      {user ? (
        <div className="rounded-md border border-slate-200 p-4 text-sm">
          <p>
            <strong>Логин:</strong> {user.username}
          </p>
          <p>
            <strong>Email:</strong> {user.email}
          </p>
          <p>
            <strong>Роль:</strong> {user.role}
          </p>
        </div>
      ) : (
        <p className="text-sm text-slate-600">Войдите в систему для просмотра профиля.</p>
      )}
    </section>
  );
}
