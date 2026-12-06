import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Объединяет CSS-классы с разрешением конфликтов утилитарных классов Tailwind CSS.
 * @param inputs Набор имён классов, условий или массивов классов.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
