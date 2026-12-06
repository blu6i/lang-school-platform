import * as React from "react";

/**
 * Возвращает значение с задержкой обновления (debounce) в миллисекундах.
 * @param value Исходное отслеживаемое значение.
 * @param delayMs Задержка перед применением нового значения в миллисекундах.
 */
export function useDebouncedValue<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = React.useState<T>(value);

  React.useEffect(() => {
    const timerId = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timerId);
  }, [value, delayMs]);

  return debounced;
}
