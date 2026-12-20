"use client";

import { useSyncExternalStore } from "react";
import {
  getDemoSessionSnapshot,
  getServerDemoSessionSnapshot,
  subscribeToDemoSession,
} from "../lib/demo-session";

export function useDemoRole() {
  return useSyncExternalStore(
    subscribeToDemoSession,
    getDemoSessionSnapshot,
    getServerDemoSessionSnapshot,
  );
}
