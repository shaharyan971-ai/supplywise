/**
 * @file rbac-server.ts
 * Server-side role-based access control middleware for Next.js App Router
 * API Route Handlers. Must only be imported in server files (route.ts, etc.).
 */

/**
 * Composable RBAC middleware for Next.js App Router API Route Handlers.
 *
 * Verifies the Clerk session, loads the user's role from the database,
 * and either blocks the request (401/403) or delegates to the wrapped handler.
 *
 * Usage:
 *   export const GET = requireRole('OWNER', 'ADMIN')(handler);
 *   export const GET = requireRole('OWNER', 'ADMIN', 'MEMBER')(handler);
 *
 * Responses:
 *   - No / invalid session  → 401 { error: 'Unauthorized', redirect: '/login' }
 *   - Session OK, wrong role → 403 { error: 'Forbidden',      redirect: '/dashboard' }
 *   - Session OK, role OK   → calls handler(req, context)
 *
 * @param allowedRoles - Rest-parameter list of permitted role strings (case-insensitive).
 * @returns A higher-order function that wraps any App Router handler.
 */
/** Generic context shape passed by Next.js to dynamic App Router handlers. */
export interface RouteContext {
  params?: Promise<Record<string, string>>;
  [key: string]: unknown;
}

export function requireRole(...allowedRoles: string[]) {
  const normalizedAllowed = allowedRoles.map((r) => r.toUpperCase());

  return (
    handler: (req: Request, context?: RouteContext) => Promise<Response>
  ) => {
    return async (req: Request, context?: RouteContext): Promise<Response> => {
      try {
        const { auth } = await import("@clerk/nextjs/server");
        const { db } = await import("@/server/db");

        // 1. Verify session via Clerk — extracts token from the request automatically
        const { userId } = await auth();

        if (!userId) {
          return new Response(
            JSON.stringify({ error: "Unauthorized", redirect: "/login" }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }

        // 2. Load the user's role from the database
        const user = await db.user.findUnique({
          where: { clerkId: userId },
          select: { role: true },
        });

        if (!user || !user.role) {
          return new Response(
            JSON.stringify({ error: "Forbidden", redirect: "/dashboard" }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          );
        }

        // 3. Check the role against the allowed list
        const userRole = user.role.toUpperCase();

        if (!normalizedAllowed.includes(userRole)) {
          return new Response(
            JSON.stringify({ error: "Forbidden", redirect: "/dashboard" }),
            { status: 403, headers: { "Content-Type": "application/json" } }
          );
        }

        // 4. Valid session + allowed role → delegate to the route handler
        return await handler(req, context);
      } catch (err) {
        console.error("[rbac] requireRole middleware error:", err);
        return new Response(
          JSON.stringify({ error: "Internal Server Error" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }
    };
  };
}
