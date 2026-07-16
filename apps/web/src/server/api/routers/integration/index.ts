import { db } from "@/server/db";
import { IntegrationSource } from "@prisma/client";
import { z } from "zod";
import { protectedProcedure, router } from "../../trpc";
import { fyndRouter } from "./fynd";

export const integrationRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const organizationId = ctx.organizationId;
    if (!organizationId) {
      throw new Error("Organization context required");
    }

    const items = await db.integration.findMany({
      where: { organizationId },
      orderBy: { source: "asc" },
      select: {
        id: true,
        source: true,
        status: true,
        lastSyncAt: true,
        lastSyncStatus: true,
        lastSyncError: true,
      },
    });

    return { items };
  }),

  getBySource: protectedProcedure
    .input(z.object({ source: z.nativeEnum(IntegrationSource) }))
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const integration = await db.integration.findFirst({
        where: {
          organizationId,
          source: input.source,
        },
        select: {
          id: true,
          source: true,
          status: true,
          lastSyncAt: true,
          lastSyncStatus: true,
          lastSyncError: true,
        },
      });

      return integration;
    }),

  fynd: fyndRouter,
});
