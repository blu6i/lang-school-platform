import * as React from "react";

import { cn } from "../../../shared/lib/utils";
import { PropertyItem } from "../../../shared/ui/property-item";
import { StatusBadge } from "../../../shared/ui/status-badge";
import { formatUserFullName } from "../lib/formatUserName";
import type { User } from "../types";

export interface UserWelcomeCardProps {
  user: User | null | undefined;
  title?: string;
  subtitle: string;
  nameLabel?: string;
  emailLabel?: string;
  phoneLabel?: string;
  roleLabel?: string;
  action?: React.ReactNode;
  className?: string;
}

/** Приветственная карточка пользователя с отображением ФИО, контактов и роли. */
export function UserWelcomeCard({
  user,
  title = "Добро пожаловать",
  subtitle,
  nameLabel = "ФИО",
  emailLabel = "Почта",
  phoneLabel = "Телефон",
  roleLabel = "Статус",
  action,
  className,
}: UserWelcomeCardProps) {
  const fullName = formatUserFullName(user);

  return (
    <div
      className={cn(
        "mx-auto rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-8 shadow-[0px_2px_2px_rgba(26,32,44,0.02),0px_4px_8px_rgba(26,32,44,0.06)]",
        className,
      )}
    >
      <h1 className="text-[24px] font-bold leading-[32px] tracking-[-0.48px] text-[var(--text-primary,#1a202c)]">
        {title}
      </h1>
      <p className="mt-2 text-[14px] leading-[20px] text-[var(--text-secondary,#4a5568)]">
        {subtitle}
      </p>

      {user && (
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PropertyItem label={nameLabel} className="w-full justify-between">
            <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
              {fullName}
            </span>
          </PropertyItem>
          <PropertyItem label={emailLabel} className="w-full justify-between">
            <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
              {user.email}
            </span>
          </PropertyItem>
          <PropertyItem label={phoneLabel} className="w-full justify-between">
            <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
              {user.primary_phone || "Не указан"}
            </span>
          </PropertyItem>
          <PropertyItem label={roleLabel} className="w-full justify-between">
            <StatusBadge status="active" label={user.role} />
          </PropertyItem>
        </div>
      )}

      {action && <div className="mt-6 flex justify-end">{action}</div>}
    </div>
  );
}
