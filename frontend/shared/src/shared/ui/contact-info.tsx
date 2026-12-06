import { Mail, Phone } from "lucide-react";

import { formatPhoneDisplay } from "../lib/phone";
import { cn } from "../lib/utils";

export interface ContactInfoProps {
  phone?: string | null;
  email?: string | null;
  className?: string;
}

/** Компактный блок отображения телефона и электронной почты с иконками. */
export function ContactInfo({ phone, email, className }: ContactInfoProps) {
  const formattedPhone = phone ? formatPhoneDisplay(phone) : "—";
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
        <Phone className="size-3.5 shrink-0 text-[var(--text-muted,#718096)]" />
        <span>{formattedPhone}</span>
      </span>
      <span className="inline-flex items-center gap-1.5 text-[12px] font-normal text-[var(--text-muted,#718096)]">
        <Mail className="size-3.5 shrink-0 text-[var(--text-muted,#718096)]" />
        <span>{email || "—"}</span>
      </span>
    </div>
  );
}
