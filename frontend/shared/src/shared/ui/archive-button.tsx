import * as React from "react";
import { Loader2 } from "lucide-react";

import { figmaIcons } from "../assets/icons";
import { cn } from "../lib/utils";

export interface ArchiveButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  size?: "sm" | "md";
}

/** Кнопка архивации сущности с иконкой архива и состоянием загрузки. */
export const ArchiveButton = React.forwardRef<
  HTMLButtonElement,
  ArchiveButtonProps
>(
  (
    {
      className,
      children = "Архивировать",
      loading = false,
      size = "sm",
      disabled,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;
    const isSmall = size === "sm";

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={cn(
          "inline-flex shrink-0 cursor-pointer items-center justify-center border border-solid border-[#e6e2da] bg-[#f3f1ec] font-medium leading-normal text-[#141717] whitespace-nowrap transition-colors hover:bg-[#ebe8df] active:bg-[#e2ddd2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
          isSmall
            ? "h-[32px] gap-[6px] rounded-[8px] px-[12px] text-[13px]"
            : "h-[40px] gap-[8px] rounded-[10px] pl-[14px] pr-[16px] text-[14px]",
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2
            className={cn(
              "shrink-0 animate-spin text-[#141717]",
              isSmall ? "size-[14px]" : "size-[16px]",
            )}
            aria-hidden="true"
          />
        ) : (
          <img
            src={figmaIcons.archive}
            alt=""
            className={cn("shrink-0", isSmall ? "size-[14px]" : "size-[16px]")}
            aria-hidden="true"
          />
        )}
        <span>{children}</span>
      </button>
    );
  },
);
ArchiveButton.displayName = "ArchiveButton";
