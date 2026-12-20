"use client";

import { useSyncExternalStore } from "react";

let currentDaySnapshot: number | null = null;

function getCurrentDaySnapshot(): number | null {
  if (typeof window === "undefined") return null;
  if (currentDaySnapshot === null) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    currentDaySnapshot = today.getTime();
  }
  return currentDaySnapshot;
}

function getServerDaySnapshot(): null {
  return null;
}

function subscribeToCurrentDay(notify: () => void): () => void {
  let timeout: ReturnType<typeof setTimeout>;

  function scheduleNextDay(): void {
    const now = new Date();
    const nextDay = new Date(now);
    nextDay.setHours(24, 0, 1, 0);
    timeout = setTimeout(() => {
      currentDaySnapshot = null;
      notify();
      scheduleNextDay();
    }, Math.max(nextDay.getTime() - now.getTime(), 1));
  }

  scheduleNextDay();
  return () => clearTimeout(timeout);
}

export function useCurrentDay(): number | null {
  return useSyncExternalStore(
    subscribeToCurrentDay,
    getCurrentDaySnapshot,
    getServerDaySnapshot,
  );
}
