import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";

import { cn } from "../lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-[var(--space-xs,8px)] whitespace-nowrap rounded-[var(--radius-md,8px)] font-medium transition-all select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-[var(--status-completed-bg,#f3f4f6)] disabled:border disabled:border-[var(--border-subtle,#ebe8df)] disabled:text-[var(--text-muted,#718096)] disabled:opacity-75 disabled:shadow-none",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)] hover:bg-[var(--brand-primary-hover,#23473c)] hover:shadow-[0px_1px_1.5px_rgba(26,32,44,0.03),0px_1px_1px_rgba(26,32,44,0.05)] active:bg-[#1b382f]",
        default:
          "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)] hover:bg-[var(--brand-primary-hover,#23473c)] hover:shadow-[0px_1px_1.5px_rgba(26,32,44,0.03),0px_1px_1px_rgba(26,32,44,0.05)] active:bg-[#1b382f]",
        secondary:
          "bg-[var(--surface-card-base,white)] border border-[var(--border-input,#d9d5ca)] text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-card-subtle,#faf9f5)] active:bg-[var(--surface-hover,#f1efea)]",
        outline:
          "bg-[var(--surface-card-base,white)] border border-[var(--border-input,#d9d5ca)] text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-card-subtle,#faf9f5)] active:bg-[var(--surface-hover,#f1efea)]",
        tertiary:
          "bg-[var(--surface-hover,#f1efea)] text-[var(--text-primary,#1a202c)] hover:bg-[#e7e4dc] active:bg-[#dcd8ce]",
        ghost:
          "bg-transparent text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-hover,#f1efea)] active:bg-[#e7e4dc] disabled:bg-transparent disabled:border-transparent",
        link:
          "bg-transparent text-[var(--brand-primary,#2d5a4c)] underline-offset-4 hover:underline active:bg-[var(--status-live-bg,#ebf5f0)] px-[var(--space-xs,8px)] disabled:bg-transparent disabled:border-transparent disabled:no-underline",
        danger:
          "bg-[var(--status-canceled-bg,#fdf0ed)] border border-[var(--border-error,#f5c6cb)] text-[var(--status-canceled-fg,#c0392b)] hover:bg-[#fbe3dd] active:bg-[#f8d2c9]",
        destructive:
          "bg-[var(--status-canceled-bg,#fdf0ed)] border border-[var(--border-error,#f5c6cb)] text-[var(--status-canceled-fg,#c0392b)] hover:bg-[#fbe3dd] active:bg-[#f8d2c9]",
        success:
          "bg-[var(--status-live-bg,#ebf5f0)] border border-[#a7d7be] text-[var(--status-live-fg,#1e6b4d)] hover:bg-[#dcf0e6] active:bg-[#cce8d9]",
      },
      size: {
        sm: "h-[var(--size-control-sm,32px)] px-3 text-[13px] leading-[18px]",
        md: "h-[var(--size-control-md,40px)] px-[var(--space-md,16px)] text-[14px] leading-[20px]",
        default: "h-[var(--size-control-md,40px)] px-[var(--space-md,16px)] text-[14px] leading-[20px]",
        lg: "h-[var(--size-control-lg,44px)] px-5 text-[14px] leading-[20px]",
        icon: "h-[var(--size-control-md,40px)] w-[var(--size-control-md,40px)] p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

/** Базовая кнопка дизайн-системы с вариантами стиля, размерами, иконками и состоянием загрузки. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      loading = false,
      disabled,
      leadingIcon,
      trailingIcon,
      children,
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
        aria-busy={loading || undefined}
        className={cn(
          buttonVariants({ variant, size }),
          loading && "opacity-92 pointer-events-none",
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          leadingIcon && <span className="inline-flex shrink-0 items-center">{leadingIcon}</span>
        )}
        {children}
        {trailingIcon && <span className="inline-flex shrink-0 items-center">{trailingIcon}</span>}
      </button>
    );
  },
);
Button.displayName = "Button";

export const iconButtonVariants = cva(
  "inline-flex items-center justify-center shrink-0 rounded-[var(--radius-md,8px)] transition-all select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary,#2d5a4c)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-[var(--status-completed-bg,#f3f4f6)] disabled:border disabled:border-[var(--border-subtle,#ebe8df)] disabled:text-[var(--text-muted,#718096)] disabled:opacity-75",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)] hover:bg-[var(--brand-primary-hover,#23473c)] active:bg-[#1b382f]",
        primary:
          "bg-[var(--brand-primary,#2d5a4c)] text-[var(--text-on-dark,#f7fafc)] hover:bg-[var(--brand-primary-hover,#23473c)] active:bg-[#1b382f]",
        secondary:
          "bg-[var(--surface-card-base,white)] border border-[var(--border-input,#d9d5ca)] text-[var(--text-primary,#1a202c)] hover:bg-[var(--surface-card-subtle,#faf9f5)] active:bg-[var(--surface-hover,#f1efea)]",
        ghost:
          "bg-transparent text-[var(--text-secondary,#4a5568)] hover:bg-[var(--surface-hover,#f1efea)] hover:text-[var(--text-primary,#1a202c)] active:bg-[#e7e4dc] disabled:bg-transparent disabled:border-transparent",
        danger:
          "bg-[var(--status-canceled-bg,#fdf0ed)] border border-[var(--border-error,#f5c6cb)] text-[var(--status-canceled-fg,#c0392b)] hover:bg-[#fbe3dd] active:bg-[#f8d2c9]",
      },
      size: {
        sm: "size-[var(--size-control-sm,32px)]",
        md: "size-[var(--size-control-md,40px)]",
        lg: "size-[var(--size-control-lg,44px)]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof iconButtonVariants> {
  loading?: boolean;
  icon?: React.ReactNode;
}

/** Квадратная кнопка-иконка с поддержкой вариантов стиля, размеров и состояния загрузки. */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      className,
      variant,
      size,
      loading = false,
      disabled,
      icon,
      children,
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
        aria-busy={loading || undefined}
        className={cn(
          iconButtonVariants({ variant, size }),
          loading && "opacity-92 pointer-events-none",
          className,
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          icon ?? children
        )}
      </button>
    );
  },
);
IconButton.displayName = "IconButton";

export interface CollapseToggleButtonProps
  extends Omit<IconButtonProps, "icon" | "variant"> {
  collapsed: boolean;
  collapsedLabel?: string;
  expandedLabel?: string;
}

/** Ghost-кнопка-иконка для сворачивания и разворачивания секций и карточек. */
export function CollapseToggleButton({
  collapsed,
  collapsedLabel = "Развернуть",
  expandedLabel = "Свернуть",
  size = "sm",
  ...props
}: CollapseToggleButtonProps) {
  const label = collapsed ? collapsedLabel : expandedLabel;
  return (
    <IconButton
      type="button"
      variant="ghost"
      size={size}
      aria-label={label}
      title={label}
      icon={
        collapsed ? (
          <ChevronDown className="size-4" />
        ) : (
          <ChevronUp className="size-4" />
        )
      }
      {...props}
    />
  );
}
