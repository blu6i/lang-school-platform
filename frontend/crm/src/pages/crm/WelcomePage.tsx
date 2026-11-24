import { UserWelcomeCard, useAuth } from "@lang-school/shared";

export function WelcomePage() {
  const { user } = useAuth();

  return (
    <UserWelcomeCard
      user={user}
      subtitle="Вы успешно вошли в систему CRM языковой школы."
      nameLabel="Сотрудник"
      roleLabel="Роль"
      className="max-w-3xl"
    />
  );
}
