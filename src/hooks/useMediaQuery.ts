import { useCallback, useSyncExternalStore } from "react";

/** Room for the keys beside the name, and the labels beside the legend: one row fewer above the neck */
export const WIDE = "(min-width: 1200px)";

const queryOf = (query: string): MediaQueryList | null =>
  typeof window.matchMedia === "function" ? window.matchMedia(query) : null;

/** Whether a media query matches, kept up to date. False where there is no matchMedia (tests). */
export const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback((onChange: () => void) => {
    const media = queryOf(query);
    media?.addEventListener("change", onChange);
    return () => media?.removeEventListener("change", onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => queryOf(query)?.matches ?? false, () => false);
};
