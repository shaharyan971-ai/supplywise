import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/server/db";
import type { UserRole } from "@prisma/client";

export const createTRPCContext = async () => {
  const { userId, orgId } = await auth();
  let organizationId: string | null = null;
  let userRole: UserRole | null = null;
  if (userId) {
    const user = await db.user.findUnique({
      where: { clerkId: userId },
      select: { organizationId: true, role: true },
    });
    organizationId = user?.organizationId ?? null;
    userRole = user?.role ?? null;
  }
  return { db, userId, orgId, organizationId, userRole };
};

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;
export const createCallerFactory = t.createCallerFactory;

const enforceAuth = t.middleware(({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: { ...ctx, userId: ctx.userId },
  });
});

export const protectedProcedure = t.procedure.use(enforceAuth);

/**
 * RBAC middleware factory. Returns a tRPC middleware that checks if the
 * authenticated user's role is in the allowed set.
 */
function requireRole(...allowedRoles: UserRole[]) {
  return t.middleware(({ ctx, next }) => {
    if (!ctx.userRole || !allowedRoles.includes(ctx.userRole)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Insufficient permissions",
      });
    }
    return next({ ctx });
  });
}

/** Requires OWNER or ADMIN role — for destructive/admin operations */
export const adminProcedure = protectedProcedure.use(
  requireRole("OWNER", "ADMIN")
);

/** Requires OWNER, ADMIN, or MEMBER role — for create/update mutations */
export const memberProcedure = protectedProcedure.use(
  requireRole("OWNER", "ADMIN", "MEMBER")
);
