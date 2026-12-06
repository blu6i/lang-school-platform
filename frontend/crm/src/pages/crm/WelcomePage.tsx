import { UserWelcomeCard, useAuth } from "@lang-school/shared";

/** Приветственная страница сотрудника после входа в систему CRM. */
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
