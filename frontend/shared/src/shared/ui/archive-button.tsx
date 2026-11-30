import * as React from "react";
import { Loader2 } from "lucide-react";

import { figmaIcons } from "../assets/icons";
import { cn } from "../lib/utils";

export interface ArchiveButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
}

export const ArchiveButton = React.forwardRef<
  HTMLButtonElement,
  ArchiveButtonProps
>(
  (
    {
      className,
      children = "Архивировать",
      loading = false,
      disabled,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={cn(
          "inline-flex h-[40px] shrink-0 cursor-pointer items-center justify-center gap-[8px] rounded-[10px] border border-solid border-[#e6e2da] bg-[#f3f1ec] pl-[14px] pr-[16px] text-[14px] font-medium leading-normal text-[#141717] whitespace-nowrap transition-colors hover:bg-[#ebe8df] active:bg-[#e2ddd2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2
            className="size-[16px] shrink-0 animate-spin text-[#141717]"
            aria-hidden="true"
          />
        ) : (
          <img
            src={figmaIcons.archive}
            alt=""
            className="size-[16px] shrink-0"
            aria-hidden="true"
          />
        )}
        <span>{children}</span>
      </button>
    );
  },
);
ArchiveButton.displayName = "ArchiveButton";
