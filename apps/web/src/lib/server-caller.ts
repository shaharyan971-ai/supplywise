import "server-only";

import { appRouter } from "@/server/api/root";
import { createCallerFactory, createTRPCContext } from "@/server/api/trpc";

const createCaller = createCallerFactory(appRouter);

/**
 * Creates a tRPC caller that runs in Server Components / RSC.
 * Uses the real Clerk auth context so RBAC works correctly.
 */
export async function createServerCaller() {
  const ctx = await createTRPCContext();
  return createCaller(ctx);
}
