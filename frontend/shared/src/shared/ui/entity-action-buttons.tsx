import * as React from "react";
import { Copy, Edit3, Plus } from "lucide-react";

import { Button, type ButtonProps } from "./button";

export type EntityActionButtonProps = ButtonProps;

/**
 * Базовая кнопка действия в шапке или секции карточки сущности (по умолчанию `size="sm"`, `variant="secondary"`).
 */
export const EntityActionButton = React.forwardRef<
  HTMLButtonElement,
  EntityActionButtonProps
>(({ variant = "secondary", size = "sm", ...props }, ref) => (
  <Button ref={ref} variant={variant} size={size} {...props} />
));
EntityActionButton.displayName = "EntityActionButton";

/**
 * Стандартная кнопка редактирования блока в карточке сущности.
 */
export const EditEntityButton = React.forwardRef<
  HTMLButtonElement,
  EntityActionButtonProps
>(({ children = "Редактировать", leadingIcon, ...props }, ref) => (
  <EntityActionButton
    ref={ref}
    type="button"
    leadingIcon={leadingIcon ?? <Edit3 className="size-3.5" />}
    {...props}
  >
    {children}
  </EntityActionButton>
));
EditEntityButton.displayName = "EditEntityButton";

/**
 * Стандартная кнопка создания копии сущности в шапке карточки.
 */
export const CopyEntityButton = React.forwardRef<
  HTMLButtonElement,
  EntityActionButtonProps
>(({ children = "Создать копию", leadingIcon, ...props }, ref) => (
  <EntityActionButton
    ref={ref}
    type="button"
    leadingIcon={leadingIcon ?? <Copy className="size-3.5" />}
    {...props}
  >
    {children}
  </EntityActionButton>
));
CopyEntityButton.displayName = "CopyEntityButton";

/**
 * Стандартная кнопка добавления элемента внутри секции карточки сущности.
 */
export const AddEntityItemButton = React.forwardRef<
  HTMLButtonElement,
  EntityActionButtonProps
>(({ children = "Добавить", leadingIcon, ...props }, ref) => (
  <EntityActionButton
    ref={ref}
    type="button"
    leadingIcon={leadingIcon ?? <Plus className="size-3.5" />}
    {...props}
  >
    {children}
  </EntityActionButton>
));
AddEntityItemButton.displayName = "AddEntityItemButton";
