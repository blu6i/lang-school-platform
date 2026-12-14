import { type FormEvent, useState } from "react";
import { submitAccountRecoveryRequest } from "../../entities/user/api";
import { figmaIcons } from "../../shared/assets/icons";
import { extractApiError } from "../../shared/lib/apiError";
import { useAuth } from "./useAuth";

type AuthScreen =
  | "login"
  | "reset-password"
  | "reset-sms-code"
  | "reset-email-sent"
  | "account-recovery"
  | "account-recovery-sent";

type LoginMethod = "email" | "phone";
type ResetMethod = "phone" | "email";

export interface AuthFlowProps {
  /** Заголовок карточки входа (например: «Вход в систему CRM» или «Вход в личный аккаунт»). */
  title?: string;
  /** Показывать ли ссылку «Восстановить аккаунт» (только для клиентского портала). */
  showAccountRecovery?: boolean;
  /** Колбэк после успешной авторизации. */
  onSuccess?: () => void;
}

/**
 * Форматирует до 10 цифр российского номера телефона по маске `(XXX) XXX-XX-XX`.
 * @param rawDigits Строка с введёнными цифрами номера без кода страны.
 */
function formatRuPhoneMask(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "").slice(0, 10);
  const p1 = digits.slice(0, 3);
  const p2 = digits.slice(3, 6);
  const p3 = digits.slice(6, 8);
  const p4 = digits.slice(8, 10);
  if (!digits.length) return "";
  let out = `(${p1}`;
  if (p1.length === 3) out += ")";
  if (p2.length) out += ` ${p2}`;
  if (p3.length) out += `-${p3}`;
  if (p4.length) out += `-${p4}`;
  return out;
}

interface FieldErrorProps {
  message?: string;
}

/** Отображает сообщение об ошибке валидации под полем формы авторизации. */
function FieldError({ message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <div className="flex items-center gap-[6px]">
      <img src={figmaIcons.errorSmall} alt="" className="size-[14px] shrink-0" />
      <p className="text-[12px] leading-[16px] text-[#c0392b]">{message}</p>
    </div>
  );
}

/** Многошаговый сценарий авторизации, восстановления пароля и восстановления аккаунта. */
export function AuthFlow({
  title = "Вход в систему CRM",
  showAccountRecovery = true,
  onSuccess,
}: AuthFlowProps) {
  const { login } = useAuth();

  const [screen, setScreen] = useState<AuthScreen>("login");
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("email");
  const [resetMethod, setResetMethod] = useState<ResetMethod>("email");

  // Поля входа
  const [identifier, setIdentifier] = useState("");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    phone?: string;
    password?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Поля восстановления пароля
  const [resetPhoneDigits, setResetPhoneDigits] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);

  // Поля анкеты восстановления аккаунта
  const [recoveryLastName, setRecoveryLastName] = useState("");
  const [recoveryFirstName, setRecoveryFirstName] = useState("");
  const [recoveryMiddleName, setRecoveryMiddleName] = useState("");
  const [recoveryLastEmail, setRecoveryLastEmail] = useState("");
  const [recoveryLastPhoneDigits, setRecoveryLastPhoneDigits] = useState("");
  const [recoveryContact, setRecoveryContact] = useState("");
  const [recoveryComment, setRecoveryComment] = useState("");
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [recoverySubmitError, setRecoverySubmitError] = useState<string | null>(null);
  const [recoveryErrors, setRecoveryErrors] = useState<{
    lastName?: string;
    firstName?: string;
    contact?: string;
  }>({});

  const resetLoginErrors = () => {
    setGeneralError(null);
    setFieldErrors({});
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetLoginErrors();

    const nextErrors: typeof fieldErrors = {};
    if (loginMethod === "email") {
      if (!identifier.trim()) {
        nextErrors.identifier = "Введите почту или логин";
      }
    } else if (phoneDigits.length < 10) {
      nextErrors.phone = "Введите номер телефона";
    }
    if (!password) {
      nextErrors.password = "Введите пароль";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    if (loginMethod === "phone") {
      setGeneralError("Вход по номеру телефона пока не поддерживается сервером — используйте почту.");
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email: identifier.trim(), password });
      onSuccess?.();
    } catch (err) {
      setGeneralError(extractApiError(err, "Неверно введены данные"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetSubmit = (e: FormEvent) => {
    e.preventDefault();
    setResetError(null);
    if (resetMethod === "phone") {
      if (resetPhoneDigits.length < 10) {
        setResetError("Введите корректный номер телефона");
        return;
      }
      setScreen("reset-sms-code");
      return;
    }
    if (!resetEmail.trim() || !resetEmail.includes("@")) {
      setResetError("Введите корректную электронную почту");
      return;
    }
    setScreen("reset-email-sent");
  };

  const handleSmsSubmit = (e: FormEvent) => {
    e.preventDefault();
    setResetError(null);
    if (smsCode.replace(/\s/g, "").length < 4) {
      setResetError("Введите код подтверждения из SMS");
      return;
    }
    setScreen("login");
  };

  const handleRecoverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRecoverySubmitError(null);
    const nextErrors: typeof recoveryErrors = {};
    if (!recoveryLastName.trim()) nextErrors.lastName = "Введите фамилию";
    if (!recoveryFirstName.trim()) nextErrors.firstName = "Введите имя";
    if (!recoveryContact.trim()) nextErrors.contact = "Укажите контакт для связи";
    if (Object.keys(nextErrors).length > 0) {
      setRecoveryErrors(nextErrors);
      return;
    }
    setRecoveryErrors({});
    setRecoverySubmitting(true);
    try {
      await submitAccountRecoveryRequest({
        last_name: recoveryLastName.trim(),
        first_name: recoveryFirstName.trim(),
        middle_name: recoveryMiddleName.trim(),
        last_email: recoveryLastEmail.trim(),
        last_phone:
          recoveryLastPhoneDigits.length === 10 ? `+7${recoveryLastPhoneDigits}` : "",
        contact: recoveryContact.trim(),
        comment: recoveryComment.trim(),
      });
      setScreen("account-recovery-sent");
    } catch (err) {
      setRecoverySubmitError(
        extractApiError(err, "Не удалось отправить заявку. Попробуйте позже."),
      );
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const backToLogin = () => {
    resetLoginErrors();
    setResetError(null);
    setScreen("login");
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#f6f4ef] p-6 sm:p-12 font-['Inter',sans-serif]">
      {/* Экран 1 & 2 & 3 & 4: Вход */}
      {screen === "login" && (
        <form
          onSubmit={handleLoginSubmit}
          noValidate
          className="flex w-full max-w-[460px] flex-col gap-[16px] rounded-[16px] border border-[#ebe8df] bg-white p-[32px] shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]"
        >
          <h1 className="text-center text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
            {title}
          </h1>

          {/* Переключатель способа входа */}
          <div className="flex w-full gap-[4px] rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-[4px]">
            <button
              type="button"
              onClick={() => {
                setLoginMethod("email");
                resetLoginErrors();
              }}
              className={
                loginMethod === "email"
                  ? "flex h-[32px] flex-1 items-center justify-center rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[13px] font-medium leading-[18px] text-[#1a202c] shadow-[0px_1px_1.5px_rgba(26,32,44,0.02),0px_1px_1px_rgba(26,32,44,0.04)]"
                  : "flex h-[32px] flex-1 cursor-pointer items-center justify-center rounded-[8px] px-[12px] text-[13px] font-medium leading-[18px] text-[#4a5568] hover:text-[#1a202c]"
              }
            >
              Почта, логин
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMethod("phone");
                resetLoginErrors();
              }}
              className={
                loginMethod === "phone"
                  ? "flex h-[32px] flex-1 items-center justify-center rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[13px] font-medium leading-[18px] text-[#1a202c] shadow-[0px_1px_1.5px_rgba(26,32,44,0.02),0px_1px_1px_rgba(26,32,44,0.04)]"
                  : "flex h-[32px] flex-1 cursor-pointer items-center justify-center rounded-[8px] px-[12px] text-[13px] font-medium leading-[18px] text-[#4a5568] hover:text-[#1a202c]"
              }
            >
              Номер телефона
            </button>
          </div>

          {/* Слот ошибки (высота 40px зарезервирована по макету Figma) */}
          <div className="flex h-[40px] w-full items-center">
            {generalError && (
              <div className="flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border border-[#f5c6cb] bg-[#fdf0ed] px-[12px]">
                <img src={figmaIcons.alert} alt="" className="size-[16px] shrink-0" />
                <p className="text-[13px] font-medium leading-[18px] text-[#c0392b]">
                  {generalError}
                </p>
              </div>
            )}
          </div>

          {/* Поле логина/почты или телефона */}
          {loginMethod === "email" ? (
            <div className="flex w-full flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Почта или логин</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <div
                className={
                  fieldErrors.identifier
                    ? "flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border-[1.5px] border-[#c0392b] bg-white px-[12px] shadow-[0px_0px_0px_3px_rgba(192,57,43,0.12)]"
                    : "flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c] focus-within:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]"
                }
              >
                <img src={figmaIcons.login} alt="" className="size-[20px] shrink-0" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="ivanov@speakflow.ru или логин"
                  autoComplete="username"
                  className="w-full bg-transparent text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
              </div>
              <FieldError message={fieldErrors.identifier} />
            </div>
          ) : (
            <div className="flex w-full flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Номер телефона</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <div
                className={
                  fieldErrors.phone
                    ? "flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border-[1.5px] border-[#c0392b] bg-white px-[12px] shadow-[0px_0px_0px_3px_rgba(192,57,43,0.12)]"
                    : "flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c] focus-within:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]"
                }
              >
                <img src={figmaIcons.phone} alt="" className="size-[20px] shrink-0" />
                <div className="flex shrink-0 items-center gap-[8px]">
                  <span className="text-[14px] leading-[20px] text-[#4a5568]">+7</span>
                  <span className="h-[20px] w-px bg-[#d9d5ca]" />
                </div>
                <input
                  type="tel"
                  value={formatRuPhoneMask(phoneDigits)}
                  onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="(___) ___-__-__"
                  autoComplete="tel"
                  className="w-full bg-transparent text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
              </div>
              <FieldError message={fieldErrors.phone} />
            </div>
          )}

          {/* Пароль + Забыли пароль? */}
          <div className="flex w-full flex-col gap-[4px]">
            <div className="flex w-full flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Пароль</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <div
                className={
                  fieldErrors.password
                    ? "flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border-[1.5px] border-[#c0392b] bg-white px-[12px] shadow-[0px_0px_0px_3px_rgba(192,57,43,0.12)]"
                    : "flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c] focus-within:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]"
                }
              >
                <img src={figmaIcons.password} alt="" className="size-[20px] shrink-0" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Введите пароль"
                  autoComplete="current-password"
                  className="w-full bg-transparent text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Показать или скрыть пароль"
                  className="shrink-0 cursor-pointer opacity-80 hover:opacity-100"
                >
                  <img src={figmaIcons.eye} alt="" className="size-[20px]" />
                </button>
              </div>
              <FieldError message={fieldErrors.password} />
            </div>

            <div className="flex w-full justify-end">
              <button
                type="button"
                onClick={() => {
                  resetLoginErrors();
                  setGeneralError("Восстановление пароля пока недоступно. Обратитесь к администратору.");
                }}
                className="flex h-[32px] cursor-pointer items-center justify-center rounded-[8px] px-[8px] text-[13px] font-medium leading-[18px] text-[#2d5a4c] hover:underline"
              >
                Забыли пароль?
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#2d5a4c] px-[20px] text-[14px] font-medium leading-[20px] text-[#f7fafc] transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {isSubmitting ? "Вход..." : "Войти"}
          </button>

          {showAccountRecovery && (
            <div className="flex w-full justify-center">
              <button
                type="button"
                onClick={() => {
                  resetLoginErrors();
                  setRecoverySubmitError(null);
                  setScreen("account-recovery");
                }}
                className="flex h-[32px] cursor-pointer items-center justify-center rounded-[8px] px-[8px] text-[13px] font-medium leading-[18px] text-[#2d5a4c] hover:underline"
              >
                Восстановить аккаунт
              </button>
            </div>
          )}
        </form>
      )}

      {/* Экран 5 & 6: Восстановление пароля (Телефон / Почта) */}
      {screen === "reset-password" && (
        <form
          onSubmit={handleResetSubmit}
          noValidate
          className="flex w-full max-w-[460px] flex-col gap-[16px] rounded-[16px] border border-[#ebe8df] bg-white p-[32px] shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]"
        >
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-center text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
              Восстановление пароля
            </h1>
            <p className="text-[14px] leading-[20px] text-[#4a5568]">
              Выберите способ получения кода или ссылки для сброса пароля.
            </p>
          </div>

          <div className="flex w-full gap-[4px] rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-[4px]">
            <button
              type="button"
              onClick={() => {
                setResetMethod("phone");
                setResetError(null);
              }}
              className={
                resetMethod === "phone"
                  ? "flex h-[32px] flex-1 items-center justify-center rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[13px] font-medium leading-[18px] text-[#1a202c] shadow-[0px_1px_1.5px_rgba(26,32,44,0.02),0px_1px_1px_rgba(26,32,44,0.04)]"
                  : "flex h-[32px] flex-1 cursor-pointer items-center justify-center rounded-[8px] px-[12px] text-[13px] font-medium leading-[18px] text-[#4a5568]"
              }
            >
              Номер телефона
            </button>
            <button
              type="button"
              onClick={() => {
                setResetMethod("email");
                setResetError(null);
              }}
              className={
                resetMethod === "email"
                  ? "flex h-[32px] flex-1 items-center justify-center rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[13px] font-medium leading-[18px] text-[#1a202c] shadow-[0px_1px_1.5px_rgba(26,32,44,0.02),0px_1px_1px_rgba(26,32,44,0.04)]"
                  : "flex h-[32px] flex-1 cursor-pointer items-center justify-center rounded-[8px] px-[12px] text-[13px] font-medium leading-[18px] text-[#4a5568]"
              }
            >
              Почта
            </button>
          </div>

          {resetMethod === "phone" ? (
            <div className="flex w-full flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Номер телефона</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <div className="flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c] focus-within:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]">
                <img src={figmaIcons.phone} alt="" className="size-[20px] shrink-0" />
                <div className="flex shrink-0 items-center gap-[8px]">
                  <span className="text-[14px] leading-[20px] text-[#4a5568]">+7</span>
                  <span className="h-[20px] w-px bg-[#d9d5ca]" />
                </div>
                <input
                  type="tel"
                  value={formatRuPhoneMask(resetPhoneDigits)}
                  onChange={(e) =>
                    setResetPhoneDigits(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="(999) 123-45-67"
                  className="w-full bg-transparent text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
              </div>
              <FieldError message={resetError ?? undefined} />
            </div>
          ) : (
            <div className="flex w-full flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Электронная почта</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <div className="flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c] focus-within:shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]">
                <img src={figmaIcons.email} alt="" className="size-[20px] shrink-0" />
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="ivanov@speakflow.ru"
                  className="w-full bg-transparent text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
              </div>
              <FieldError message={resetError ?? undefined} />
            </div>
          )}

          <button
            type="submit"
            className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#2d5a4c] px-[20px] text-[14px] font-medium leading-[20px] text-[#f7fafc] hover:opacity-95"
          >
            {resetMethod === "phone" ? "Получить код" : "Отправить ссылку"}
          </button>

          <div className="flex w-full justify-center">
            <button
              type="button"
              onClick={backToLogin}
              className="flex h-[32px] cursor-pointer items-center justify-center rounded-[8px] px-[8px] text-[13px] font-medium leading-[18px] text-[#2d5a4c] hover:underline"
            >
              Вернуться ко входу
            </button>
          </div>
        </form>
      )}

      {/* Экран 7: Ввод кода из SMS */}
      {screen === "reset-sms-code" && (
        <form
          onSubmit={handleSmsSubmit}
          noValidate
          className="flex w-full max-w-[460px] flex-col gap-[16px] rounded-[16px] border border-[#ebe8df] bg-white p-[32px] shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]"
        >
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
              Введите код из SMS
            </h1>
            <p className="text-[14px] leading-[20px] text-[#4a5568]">
              Отправили код подтверждения на номер +7 {formatRuPhoneMask(resetPhoneDigits)}.
            </p>
          </div>

          <div className="flex w-full flex-col gap-[6px]">
            <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
              <span className="text-[#4a5568]">Код подтверждения</span>
              <span className="text-[#c0392b]">*</span>
            </label>
            <div className="flex h-[40px] w-full items-center gap-[8px] rounded-[8px] border-2 border-[#2d5a4c] bg-white px-[12px] shadow-[0px_0px_0px_3px_rgba(45,90,76,0.16)]">
              <input
                type="text"
                inputMode="numeric"
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value)}
                placeholder="482 910"
                className="w-full bg-transparent text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
              />
            </div>
            <FieldError message={resetError ?? undefined} />
          </div>

          <button
            type="submit"
            className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#2d5a4c] px-[20px] text-[14px] font-medium leading-[20px] text-[#f7fafc] hover:opacity-95"
          >
            Подтвердить
          </button>

          <div className="flex w-full justify-center">
            <button
              type="button"
              onClick={backToLogin}
              className="flex h-[32px] cursor-pointer items-center justify-center rounded-[8px] px-[8px] text-[13px] font-medium leading-[18px] text-[#2d5a4c] hover:underline"
            >
              Вернуться ко входу
            </button>
          </div>
        </form>
      )}

      {/* Экран 8: Ссылка отправлена на почту */}
      {screen === "reset-email-sent" && (
        <div className="flex w-full max-w-[460px] flex-col items-center gap-[16px] rounded-[16px] border border-[#ebe8df] bg-white p-[32px] text-center shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]">
          <div className="flex size-[48px] items-center justify-center rounded-full border border-[#1e6b4d] bg-[#ebf5f0]">
            <img src={figmaIcons.check} alt="" className="size-[24px]" />
          </div>
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
              Ссылка отправлена
            </h1>
            <p className="text-[14px] leading-[20px] text-[#4a5568]">
              Письмо со ссылкой для восстановления доступа отправлено на:
            </p>
            <p className="text-[14px] font-medium leading-[20px] text-[#4a5568]">
              {resetEmail}.
            </p>
          </div>
          <button
            type="button"
            onClick={backToLogin}
            className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#2d5a4c] px-[20px] text-[14px] font-medium leading-[20px] text-[#f7fafc] hover:opacity-95"
          >
            Вернуться ко входу
          </button>
        </div>
      )}

      {/* Экран 9: Восстановление аккаунта (Анкета) */}
      {screen === "account-recovery" && (
        <form
          onSubmit={handleRecoverySubmit}
          noValidate
          className="flex w-full max-w-[520px] flex-col gap-[16px] rounded-[16px] border border-[#ebe8df] bg-white p-[32px] shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]"
        >
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-center text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
              Восстановление аккаунта
            </h1>
            <p className="text-[14px] leading-[20px] text-[#4a5568]">
              Заполните анкету для восстановления аккаунта.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Фамилия</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="text"
                value={recoveryLastName}
                onChange={(e) => setRecoveryLastName(e.target.value)}
                placeholder="Иванов"
                className="h-[40px] w-full rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] placeholder:text-[#718096] focus:border-2 focus:border-[#2d5a4c] focus:outline-none"
              />
              <FieldError message={recoveryErrors.lastName} />
            </div>

            <div className="flex flex-col gap-[6px]">
              <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
                <span className="text-[#4a5568]">Имя</span>
                <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="text"
                value={recoveryFirstName}
                onChange={(e) => setRecoveryFirstName(e.target.value)}
                placeholder="Иван"
                className="h-[40px] w-full rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] placeholder:text-[#718096] focus:border-2 focus:border-[#2d5a4c] focus:outline-none"
              />
              <FieldError message={recoveryErrors.firstName} />
            </div>
          </div>

          <div className="flex flex-col gap-[6px]">
            <label className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
              Отчество
            </label>
            <input
              type="text"
              value={recoveryMiddleName}
              onChange={(e) => setRecoveryMiddleName(e.target.value)}
              placeholder="Иванович (необязательно)"
              className="h-[40px] w-full rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] placeholder:text-[#718096] focus:border-2 focus:border-[#2d5a4c] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
                Последняя почта
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.email} alt="" className="size-[20px] shrink-0" />
                <input
                  type="email"
                  value={recoveryLastEmail}
                  onChange={(e) => setRecoveryLastEmail(e.target.value)}
                  placeholder="old@mail.ru"
                  className="w-full bg-transparent text-[14px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-[6px]">
              <label className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
                Последний номер
              </label>
              <div className="flex h-[40px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-2 focus-within:border-[#2d5a4c]">
                <img src={figmaIcons.phone} alt="" className="size-[20px] shrink-0" />
                <div className="flex shrink-0 items-center gap-[8px]">
                  <span className="text-[14px] text-[#4a5568]">+7</span>
                  <span className="h-[20px] w-px bg-[#d9d5ca]" />
                </div>
                <input
                  type="tel"
                  value={formatRuPhoneMask(recoveryLastPhoneDigits)}
                  onChange={(e) =>
                    setRecoveryLastPhoneDigits(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  placeholder="(___) ___-__-__"
                  className="w-full bg-transparent text-[14px] text-[#1a202c] placeholder:text-[#718096] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-[6px]">
            <label className="flex items-center gap-[4px] text-[13px] font-medium leading-[18px]">
              <span className="text-[#4a5568]">Контактный телефон или почта</span>
              <span className="text-[#c0392b]">*</span>
            </label>
            <input
              type="text"
              value={recoveryContact}
              onChange={(e) => setRecoveryContact(e.target.value)}
              placeholder="+7 (999) 123-45-67 или new@mail.ru"
              className="h-[40px] w-full rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] placeholder:text-[#718096] focus:border-2 focus:border-[#2d5a4c] focus:outline-none"
            />
            <FieldError message={recoveryErrors.contact} />
          </div>

          <div className="flex flex-col gap-[6px]">
            <label className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
              Комментарий
            </label>
            <textarea
              value={recoveryComment}
              onChange={(e) => setRecoveryComment(e.target.value)}
              placeholder="Сменился номер телефона"
              rows={3}
              className="min-h-[96px] w-full resize-none rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] py-[10px] text-[14px] leading-[20px] text-[#1a202c] placeholder:text-[#718096] focus:border-2 focus:border-[#2d5a4c] focus:outline-none"
            />
          </div>

          {recoverySubmitError && (
            <div className="flex w-full items-center gap-[8px] rounded-[8px] border border-[#f5c6cb] bg-[#fdf0ed] px-[12px] py-[10px]">
              <img src={figmaIcons.alert} alt="" className="size-[16px] shrink-0" />
              <p className="text-[13px] font-medium leading-[18px] text-[#c0392b]">
                {recoverySubmitError}
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={recoverySubmitting}
            className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#2d5a4c] px-[20px] text-[14px] font-medium leading-[20px] text-[#f7fafc] hover:opacity-95 disabled:opacity-60"
          >
            {recoverySubmitting ? "Отправка..." : "Отправить"}
          </button>

          <div className="flex w-full justify-center">
            <button
              type="button"
              onClick={backToLogin}
              className="flex h-[32px] cursor-pointer items-center justify-center rounded-[8px] px-[8px] text-[13px] font-medium leading-[18px] text-[#2d5a4c] hover:underline"
            >
              Вернуться ко входу
            </button>
          </div>
        </form>
      )}

      {/* Экран 10: Заявка на восстановление отправлена */}
      {screen === "account-recovery-sent" && (
        <div className="flex w-full max-w-[460px] flex-col items-center gap-[16px] rounded-[16px] border border-[#ebe8df] bg-white p-[32px] text-center shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]">
          <div className="flex size-[48px] items-center justify-center rounded-full border border-[#1e6b4d] bg-[#ebf5f0]">
            <img src={figmaIcons.check} alt="" className="size-[24px]" />
          </div>
          <div className="flex flex-col gap-[6px]">
            <h1 className="text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[#1a202c]">
              Заявка отправлена
            </h1>
            <p className="text-[14px] leading-[20px] text-[#4a5568]">
              Мы получили данные для восстановления аккаунта. Специалист свяжется с вами в
              ближайшее время.
            </p>
          </div>
          <button
            type="button"
            onClick={backToLogin}
            className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#2d5a4c] px-[20px] text-[14px] font-medium leading-[20px] text-[#f7fafc] hover:opacity-95"
          >
            Вернуться ко входу
          </button>
        </div>
      )}
    </div>
  );
}
