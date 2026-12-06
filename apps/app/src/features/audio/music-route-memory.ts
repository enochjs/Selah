import { useCallback, useEffect } from "react";
import * as ExpoRouter from "expo-router";
import type { Href } from "expo-router";

// Non-persistent in-memory music route memory (for cross-tab restoration)
let rememberedMusicRoute: Href = "/music";

export function rememberMusicRoute(route: Href): void {
  rememberedMusicRoute = route;
}

export function getRememberedMusicRoute(): Href {
  return rememberedMusicRoute;
}

export function resetRememberedMusicRoute(): void {
  rememberedMusicRoute = "/music";
}

const useRouteFocus: (effect: () => void) => void = (() => {
  try {
    const fn = (ExpoRouter as { useFocusEffect?: unknown }).useFocusEffect;
    if (typeof fn === "function") {
      return fn as (effect: () => void) => void;
    }
  } catch {
    // Partial mocks of expo-router in unit tests may throw on missing exports.
  }
  return (effect: () => void) => {
    useEffect(effect, [effect]);
  };
})();

export function useRememberMusicRoute(route: Href | null): void {
  const routeKey = route === null ? "" : JSON.stringify(route);
  const remember = useCallback(() => {
    if (route) rememberMusicRoute(route);
    // routeKey captures semantic equality for Href objects without churn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);
  useRouteFocus(remember);
}
