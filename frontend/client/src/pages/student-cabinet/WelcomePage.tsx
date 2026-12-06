import { LogoutButton, UserWelcomeCard, useAuth } from "@lang-school/shared";

/** Стартовая приветственная страница личного кабинета ученика. */
export function WelcomePage() {
  const { user } = useAuth();

  return (
    <UserWelcomeCard
      user={user}
      subtitle="Вы вошли в личный кабинет ученика языковой школы."
      className="max-w-2xl"
      action={
        <LogoutButton
          size="md"
          label="Выйти из аккаунта"
          showIcon={false}
        />
      }
    />
  );
}
