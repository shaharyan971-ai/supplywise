"use client";

import { useEffect } from "react";
import { initTooltipSystem, destroyTooltipSystem } from "@/lib/tooltip-system";

/**
 * Initializes the global shared tooltip system on the client.
 * Render this once in the root layout.
 */
export function TooltipSystemInitializer() {
  useEffect(() => {
    initTooltipSystem();
    return () => {
      destroyTooltipSystem();
    };
  }, []);

  return null;
}
