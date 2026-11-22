import { useAuth } from "@lang-school/shared";

export function WelcomePage() {
  const { user, logout } = useAuth();

  const fullName =
    [user?.last_name, user?.first_name, user?.middle_name].filter(Boolean).join(" ") ||
    user?.email ||
    "Пользователь";

  return (
    <div className="mx-auto max-w-2xl rounded-[16px] border border-[#ebe8df] bg-white p-8 shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]">
      <h1 className="text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
        Добро пожаловать
      </h1>
      <p className="mt-2 text-[14px] leading-[20px] text-[#4a5568]">
        Вы вошли в личный кабинет ученика языковой школы.
      </p>

      {user && (
        <div className="mt-6 grid grid-cols-1 gap-4 rounded-[12px] border border-[#ebe8df] bg-[#faf9f5] p-4 sm:grid-cols-2">
          <div>
            <p className="text-[12px] text-[#718096]">ФИО</p>
            <p className="text-[14px] font-medium text-[#1a202c]">{fullName}</p>
          </div>
          <div>
            <p className="text-[12px] text-[#718096]">Электронная почта</p>
            <p className="text-[14px] font-medium text-[#1a202c]">{user.email}</p>
          </div>
          <div>
            <p className="text-[12px] text-[#718096]">Телефон</p>
            <p className="text-[14px] font-medium text-[#1a202c]">
              {user.primary_phone || "Не указан"}
            </p>
          </div>
          <div>
            <p className="text-[12px] text-[#718096]">Роль</p>
            <p className="text-[14px] font-medium text-[#1a202c]">{user.role}</p>
          </div>
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={() => void logout()}
          className="flex h-[40px] cursor-pointer items-center justify-center rounded-[8px] bg-[#f1efea] px-[16px] text-[13px] font-medium text-[#1a202c] hover:bg-[#e5e2da]"
        >
          Выйти из аккаунта
        </button>
      </div>
    </div>
  );
}
