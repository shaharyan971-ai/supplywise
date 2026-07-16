/**
 * @file rbac.ts
 * Barrel re-export for backward compatibility.
 *
 * ⚠️  Do NOT import this file from "use client" components.
 *     Import from "@/lib/rbac-client" for client-side guards.
 *     Import from "@/lib/rbac-server" for API route middleware.
 */
export { waitForAuth, guardPage } from "./rbac-client";
export { requireRole } from "./rbac-server";
