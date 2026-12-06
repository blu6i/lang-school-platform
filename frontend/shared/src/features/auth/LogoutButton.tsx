import { figmaIcons } from "../../shared/assets/icons";
import { Button, type ButtonProps } from "../../shared/ui/button";
import { useAuth } from "./useAuth";

export interface LogoutButtonProps
  extends Omit<ButtonProps, "onClick" | "children"> {
  label?: string;
  showIcon?: boolean;
}

/** Кнопка выхода из текущей пользовательской сессии. */
export function LogoutButton({
  label = "Выход",
  showIcon = true,
  variant = "tertiary",
  size = "sm",
  leadingIcon,
  ...props
}: LogoutButtonProps) {
  const { logout } = useAuth();

  return (
    <Button
      variant={variant}
      size={size}
      onClick={() => void logout()}
      leadingIcon={
        leadingIcon ??
        (showIcon ? (
          <img src={figmaIcons.logout} alt="" className="size-4 shrink-0" />
        ) : undefined)
      }
      {...props}
    >
      {label}
    </Button>
  );
}
