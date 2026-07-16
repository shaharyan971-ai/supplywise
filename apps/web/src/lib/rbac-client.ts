/**
 * @file rbac-client.ts
 * Client-side role-based access control helpers.
 * Safe to import in "use client" components.
 */
import { toast } from "sonner";

/** Minimal shape of the browser-injected window.Clerk singleton. */
interface ClerkInstance {
  loaded?: boolean;
  user?: {
    publicMetadata?: Record<string, unknown>;
  } | null;
}

/** Safely reads the Clerk singleton injected onto window by @clerk/nextjs. */
function getClerk(): ClerkInstance | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { Clerk?: ClerkInstance }).Clerk ?? null;
}

/**
 * Wait for the Clerk auth session to load by polling the window.Clerk object.
 * Retries up to 10 times, 200ms apart, before timing out (~2s total).
 *
 * Usage:
 *   await waitForAuth();
 *
 * @returns Promise resolving to true if Clerk is loaded, false if timed out.
 */
export async function waitForAuth(): Promise<boolean> {
  if (typeof window === "undefined") return false;

  for (let i = 0; i < 10; i++) {
    const clerk = getClerk();
    if (clerk && (clerk.loaded || clerk.user !== undefined)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

/**
 * Guard a frontend page based on the allowed roles.
 *
 * Flow:
 *   1. Checks that a Clerk user session exists — if not, shows a toast and
 *      redirects to /sign-in.
 *   2. Fetches the live role from /api/auth/role and caches it in localStorage.
 *      If the endpoint is unreachable, falls back to the localStorage cache or
 *      Clerk publicMetadata.role (logs the fallback, does not crash).
 *   3. Compares the role against allowedRoles (case-insensitive).
 *      If denied, shows a toast and redirects to /dashboard.
 *
 * Example usage:
 *   async function init() {
 *     await waitForAuth();
 *     const allowed = await guardPage(['admin', 'manager']);
 *     if (!allowed) return;
 *     await loadPageData();
 *   }
 *
 * @param allowedRoles - List of roles permitted to view the page.
 * @returns Promise resolving to true if access is granted, false otherwise.
 */
export async function guardPage(allowedRoles: string[]): Promise<boolean> {
  if (typeof window === "undefined") return false;

  const clerk = getClerk();
  if (!clerk || !clerk.user) {
    toast.error("Please log in to access this page.");
    window.location.href = "/sign-in";
    return false;
  }

  let role: string | null = null;

  try {
    // Primary: fetch the live role from the dedicated backend endpoint
    const res = await fetch("/api/auth/role", {
      headers: { "Cache-Control": "no-cache" },
    });

    if (res.ok) {
      const data = await res.json();
      role = data.role;
      if (role) {
        localStorage.setItem("user_role", role); // Persist for offline fallback
      }
    } else {
      throw new Error(`Server returned status ${res.status}`);
    }
  } catch (err) {
    // FALLBACK: backend unreachable — use locally cached role, log but do not crash
    console.warn(
      "[rbac] Backend role-check endpoint is unreachable. " +
        "Falling back to locally cached session role.",
      err
    );
    role =
      localStorage.getItem("user_role") ||
      (clerk.user?.publicMetadata?.["role"] as string | null) ||
      null;
  }

  if (!role) {
    toast.error("Access Denied: Role not found.");
    window.location.href = "/dashboard";
    return false;
  }

  const normalizedAllowed = allowedRoles.map((r) => r.toUpperCase());
  const normalizedUserRole = role.toUpperCase();

  if (!normalizedAllowed.includes(normalizedUserRole)) {
    toast.error("Access Denied: You do not have permission to view this page.");
    window.location.href = "/dashboard";
    return false;
  }

  return true;
}
