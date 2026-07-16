import { db } from "@/server/db";
import { router, protectedProcedure, memberProcedure, adminProcedure } from "../trpc";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { cached, invalidateCache } from "utils";

const skuInputBase = z.object({
  internalSKU: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  brand: z.string().optional(),
  costPrice: z.number().nonnegative(),
  sellingPrice: z.number().nonnegative(),
  leadTimeDays: z.number().int().positive(),
  moq: z.number().int().positive().optional(),
  safetyStockDays: z.number().int().nonnegative().optional(),
  targetDOH: z.number().int().positive().optional(),
  sourceMapping: z.record(z.string(), z.string()).optional(),
});

export const skuRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          search: z.string().optional(),
          limit: z.number().min(1).max(100).default(50),
          cursor: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const limit = input?.limit ?? 50;
      const cursor = input?.cursor;

      const where =
        input?.search && input.search.trim().length > 0
          ? {
              organizationId,
              OR: [
                {
                  internalSKU: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
                {
                  name: {
                    contains: input.search,
                    mode: "insensitive" as const,
                  },
                },
              ],
            }
          : { organizationId };

      const hasFilters = !!(input?.search?.trim() || cursor);

      const fetchData = async () => {
        const items = await db.sKU.findMany({
          where,
          take: limit + 1,
          ...(cursor && { cursor: { id: cursor }, skip: 1 }),
          orderBy: [{ internalSKU: "asc" }],
        });

        let nextCursor: string | undefined;
        if (items.length > limit) {
          const next = items.pop();
          nextCursor = next?.id;
        }

        return { items, nextCursor };
      };

      if (hasFilters) {
        return fetchData();
      }
      return cached(`sku:list:${organizationId}:${limit}`, 60, fetchData);
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const sku = await db.sKU.findFirst({
        where: { id: input.id, organizationId },
      });

      if (!sku) {
        throw new Error("SKU not found");
      }

      return sku;
    }),

  create: memberProcedure
    .input(skuInputBase)
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const existing = await db.sKU.findFirst({
        where: { organizationId, internalSKU: input.internalSKU },
      });
      if (existing) {
        throw new Error("A SKU with this internalSKU already exists");
      }

      const sku = await db.sKU.create({
        data: {
          organizationId,
          internalSKU: input.internalSKU,
          name: input.name,
          description: input.description,
          category: input.category,
          brand: input.brand,
          costPrice: input.costPrice,
          sellingPrice: input.sellingPrice,
          leadTimeDays: input.leadTimeDays,
          moq: input.moq ?? 1,
          safetyStockDays: input.safetyStockDays ?? 7,
          targetDOH: input.targetDOH ?? 30,
          sourceMapping: input.sourceMapping ?? {},
        },
      });

      await invalidateCache(`sku:list:${organizationId}:50`);
      return sku;
    }),

  update: memberProcedure
    .input(
      skuInputBase
        .partial()
        .extend({ id: z.string().min(1), internalSKU: z.string().min(1).optional() })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const existing = await db.sKU.findFirst({
        where: { id: input.id, organizationId },
      });
      if (!existing) {
        throw new Error("SKU not found");
      }

      if (input.internalSKU && input.internalSKU !== existing.internalSKU) {
        const conflict = await db.sKU.findFirst({
          where: {
            organizationId,
            internalSKU: input.internalSKU,
            NOT: { id: input.id },
          },
        });
        if (conflict) {
          throw new Error("Another SKU with this internalSKU already exists");
        }
      }

      const sku = await db.sKU.update({
        where: { id: input.id },
        data: {
          internalSKU: input.internalSKU ?? existing.internalSKU,
          name: input.name ?? existing.name,
          description: input.description ?? existing.description,
          category: input.category ?? existing.category,
          brand: input.brand ?? existing.brand,
          costPrice: input.costPrice ?? existing.costPrice,
          sellingPrice: input.sellingPrice ?? existing.sellingPrice,
          leadTimeDays: input.leadTimeDays ?? existing.leadTimeDays,
          moq: input.moq ?? existing.moq,
          safetyStockDays: input.safetyStockDays ?? existing.safetyStockDays,
          targetDOH: input.targetDOH ?? existing.targetDOH,
          sourceMapping: (input.sourceMapping ??
            existing.sourceMapping) as unknown as Prisma.InputJsonValue,
        },
      });

      await invalidateCache(`sku:list:${organizationId}:50`);
      return sku;
    }),

  delete: adminProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const existing = await db.sKU.findFirst({
        where: { id: input.id, organizationId },
        include: {
          inventory: true,
          orderItems: true,
          purchaseOrderItems: true,
        },
      });

      if (!existing) {
        throw new Error("SKU not found");
      }

      if (
        existing.inventory.length > 0 ||
        existing.orderItems.length > 0 ||
        existing.purchaseOrderItems.length > 0
      ) {
        throw new Error(
          "Cannot delete SKU that is referenced by inventory, orders, or purchase orders"
        );
      }

      await db.sKU.delete({ where: { id: input.id } });

      await invalidateCache(`sku:list:${organizationId}:50`);
      return { success: true };
    }),
});

