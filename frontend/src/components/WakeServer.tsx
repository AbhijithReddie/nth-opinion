"use client";

import { useEffect } from "react";
import { wakeServer } from "@/lib/sseClient";

/**
 * Wakes the AI server as soon as any page opens (the free server sleeps when nobody
 * has used it for a while), so it's usually ready by the time the user sends a message.
 */
export function WakeServer() {
  useEffect(() => {
    wakeServer();
  }, []);
  return null;
}
