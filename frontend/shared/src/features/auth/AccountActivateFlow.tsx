import { type FormEvent, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";

import { getCurrentUser } from "../../entities/user/api";
import {
  acceptStaffInvite,
  validateStaffInvite,
} from "../../entities/user/staffApi";
import type { StaffInviteValidation } from "../../entities/user/staffTypes";
import { RoleBadge } from "../../entities/user/ui/RoleBadge";
import { getActivePortal, tokenStorage } from "../../shared/api/axios";
import { figmaIcons } from "../../shared/assets/icons";
import { extractApiError } from "../../shared/lib/apiError";
import { Button } from "../../shared/ui/button";

export interface AccountActivateFlowProps {
  /** Одноразовый токен приглашения из query-параметра URL. */
  token: string;
  /** Колбэк перехода на экран входа в CRM. */
  onGoToLogin: () => void;
  /** Колбэк после успешной активации и входа. */
  onSuccess?: () => void;
}

interface FieldErrorProps {
  message?: string;
}

function FieldError({ message }: FieldErrorProps) {
  if (!message) return null;
  return (
    <div className="flex items-center gap-[6px]">
      <img src={figmaIcons.errorSmall} alt="" className="size-[14px] shrink-0" />
      <p className="text-[12px] leading-[16px] text-[#c0392b]">{message}</p>
    </div>
  );
}

/**
 * Экран активации учётной записи сотрудника CRM по одноразовому приглашению.
 */
export function AccountActivateFlow({
  token,
  onGoToLogin,
  onSuccess,
}: AccountActivateFlowProps) {
  const queryClient = useQueryClient();
  const portal = getActivePortal();

  const [invite, setInvite] = useState<StaffInviteValidation | null>(null);
  const [isValidating, setIsValidating] = useState(true);
  const [isTokenInvalid, setIsTokenInvalid] = useState(false);

  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    passwordConfirm?: string;
  }>({});

  useEffect(() => {
    let cancelled = false;

    async function checkToken() {
      if (!token.trim()) {
        setIsTokenInvalid(true);
        setIsValidating(false);
        return;
      }
      setIsValidating(true);
      setIsTokenInvalid(false);
      try {
        const data = await validateStaffInvite(token);
        if (!cancelled) {
          setInvite(data);
        }
      } catch {
        if (!cancelled) {
          setIsTokenInvalid(true);
        }
      } finally {
        if (!cancelled) {
          setIsValidating(false);
        }
      }
    }

    void checkToken();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    const errors: { password?: string; passwordConfirm?: string } = {};

    if (password.length < 8) {
      errors.password = "Пароль должен содержать не менее 8 символов";
    }
    if (password !== passwordConfirm) {
      errors.passwordConfirm = "Пароли не совпадают";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const tokens = await acceptStaffInvite({
        token,
        password,
        password_confirm: passwordConfirm,
      });
      tokenStorage.set(tokens);
      const user = await getCurrentUser();
      queryClient.setQueryData(["auth", "me", portal], user);
      onSuccess?.();
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data && typeof err.response.data === "object") {
        const data = err.response.data as Record<string, unknown>;
        if (Array.isArray(data.password) && typeof data.password[0] === "string") {
          setFieldErrors({ password: data.password[0] });
          return;
        }
        if (Array.isArray(data.password_confirm) && typeof data.password_confirm[0] === "string") {
          setFieldErrors({ passwordConfirm: data.password_confirm[0] });
          return;
        }
      }
      setGeneralError(extractApiError(err, "Не удалось активировать учётную запись"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isValidating) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#f6f4ef] p-6">
        <div className="w-full max-w-[460px] rounded-[16px] border border-[#e8e3db] bg-white p-[32px] text-center shadow-[0px_12px_32px_0px_#141a1f14]">
          <p className="text-[14px] text-[#737a87]">Проверка приглашения...</p>
        </div>
      </div>
    );
  }

  if (isTokenInvalid || !invite) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#f6f4ef] p-6">
        <div className="flex w-full max-w-[460px] flex-col items-center gap-[18px] rounded-[16px] border border-[#e8e3db] bg-white p-[32px] shadow-[0px_12px_32px_0px_#141a1f14]">
          <div className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-[#fef2f2]">
            <img src={figmaIcons.alert} alt="" className="size-[24px]" />
          </div>
          <h1 className="text-center text-[20px] font-bold leading-snug text-[#1c242e]">
            Ссылка недействительна или устарела
          </h1>
          <p className="text-center text-[13px] leading-relaxed text-[#737a87]">
            Срок действия приглашения истёк или оно уже было использовано.
            Обратитесь к руководителю для получения новой ссылки.
          </p>
          <Button
            type="button"
            variant="primary"
            size="md"
            className="w-full"
            onClick={onGoToLogin}
          >
            Перейти ко входу в CRM
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#f6f4ef] p-6">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex w-full max-w-[460px] flex-col gap-[18px] rounded-[16px] border border-[#e8e3db] bg-white p-[32px] shadow-[0px_12px_32px_0px_#141a1f14]"
      >
        <h1 className="text-[20px] font-bold leading-normal text-[#1c242e]">
          Активация учётной записи
        </h1>

        <div className="flex flex-col gap-[6px] rounded-[12px] border border-[#e8e3db] bg-[#faf9f5] px-[14px] py-[12px]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[14px] font-semibold text-[#1c242e]">
              {invite.full_name}
            </p>
            <RoleBadge role={invite.role} />
          </div>
          <p className="text-[12px] text-[#737a87]">{invite.email}</p>
        </div>

        {generalError && (
          <div className="rounded-[8px] border border-[#f5c6cb] bg-[#fdf2f2] px-3 py-2 text-[13px] text-[#c0392b]">
            {generalError}
          </div>
        )}

        <div className="flex flex-col gap-[6px]">
          <label className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
            Новый пароль *
          </label>
          <div
            className={`flex h-[40px] items-center gap-[8px] rounded-[8px] border bg-white px-[12px] ${
              fieldErrors.password ? "border-[#c0392b]" : "border-[#d9d5ca]"
            }`}
          >
            <img src={figmaIcons.password} alt="" className="size-[20px] shrink-0" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }}
              placeholder="••••••••••"
              className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none placeholder:text-[#718096]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="shrink-0 opacity-75 hover:opacity-100"
              aria-label="Показать или скрыть пароль"
            >
              <img src={figmaIcons.eye} alt="" className="size-[20px]" />
            </button>
          </div>
          <FieldError message={fieldErrors.password} />
        </div>

        <div className="flex flex-col gap-[6px]">
          <label className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
            Подтверждение пароля *
          </label>
          <div
            className={`flex h-[40px] items-center gap-[8px] rounded-[8px] border bg-white px-[12px] ${
              fieldErrors.passwordConfirm ? "border-[#c0392b]" : "border-[#d9d5ca]"
            }`}
          >
            <img src={figmaIcons.password} alt="" className="size-[20px] shrink-0" />
            <input
              type={showConfirm ? "text" : "password"}
              value={passwordConfirm}
              onChange={(e) => {
                setPasswordConfirm(e.target.value);
                setFieldErrors((prev) => ({ ...prev, passwordConfirm: undefined }));
              }}
              placeholder="••••••••••"
              className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none placeholder:text-[#718096]"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              className="shrink-0 opacity-75 hover:opacity-100"
              aria-label="Показать или скрыть подтверждение пароля"
            >
              <img src={figmaIcons.eye} alt="" className="size-[20px]" />
            </button>
          </div>
          <FieldError message={fieldErrors.passwordConfirm} />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="md"
          loading={isSubmitting}
          className="w-full"
        >
          Активировать и войти
        </Button>
      </form>
    </div>
  );
}
