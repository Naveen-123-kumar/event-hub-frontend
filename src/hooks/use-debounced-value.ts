"use client";

import { useEffect, useState } from "react";

export const DEFAULT_SEARCH_DEBOUNCE_MS = 400;

export function useDebouncedValue<T>(
  value: T,
  delayMs = DEFAULT_SEARCH_DEBOUNCE_MS,
) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
