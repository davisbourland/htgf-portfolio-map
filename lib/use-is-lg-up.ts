"use client";

import { useSyncExternalStore } from "react";

const LG_UP_QUERY = "(min-width: 1024px)";

function subscribeLgUp(onChange: () => void) {
  const mq = window.matchMedia(LG_UP_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Tailwind `lg` and up — desktop map layout and new-tab company links. */
export function useIsLgUp() {
  return useSyncExternalStore(
    subscribeLgUp,
    () => window.matchMedia(LG_UP_QUERY).matches,
    () => false,
  );
}
