import { z } from "zod";
import { router, protectedProcedure, memberProcedure, adminProcedure } from "../trpc";
import { db } from "@/server/db";
import { cached, invalidateCache } from "utils";

export const vendorRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().min(1).max(100).default(50),
          activeOnly: z.boolean().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const activeOnly = input?.activeOnly !== false;
      const limit = input?.limit ?? 50;
      const cacheKey = `vendor:list:${organizationId}:${activeOnly}:${limit}`;

      return cached(cacheKey, 120, async () => {
        const items = await db.vendor.findMany({
          where: {
            organizationId,
            ...(activeOnly && { isActive: true }),
          },
          take: limit,
          orderBy: { name: "asc" },
        });
        return { items };
      });
    }),

  create: memberProcedure
    .input(
      z.object({
        name: z.string().min(1),
        contactEmail: z.string().email().optional(),
        contactPhone: z.string().optional(),
        address: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const vendor = await db.vendor.create({
        data: {
          organizationId,
          name: input.name,
          contactEmail: input.contactEmail,
          contactPhone: input.contactPhone,
          address: input.address,
        },
      });
      await invalidateCache(`vendor:list:${organizationId}:true:50`, `vendor:list:${organizationId}:false:50`);
      return vendor;
    }),

  update: memberProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).optional(),
        contactEmail: z.string().email().optional().nullable(),
        contactPhone: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const { id, ...data } = input;
      const vendor = await db.vendor.update({
        where: {
          id,
          organizationId,
        },
        data: {
          ...(data.name != null && { name: data.name }),
          ...(data.contactEmail !== undefined && { contactEmail: data.contactEmail }),
          ...(data.contactPhone !== undefined && { contactPhone: data.contactPhone }),
          ...(data.address !== undefined && { address: data.address }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
        },
      });
      await invalidateCache(`vendor:list:${organizationId}:true:50`, `vendor:list:${organizationId}:false:50`);
      return vendor;
    }),

  delete: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const vendor = await db.vendor.delete({
        where: {
          id: input.id,
          organizationId,
        },
      });
      await invalidateCache(`vendor:list:${organizationId}:true:50`, `vendor:list:${organizationId}:false:50`);
      return vendor;
    }),
});
