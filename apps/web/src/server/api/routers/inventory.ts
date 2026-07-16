import { z } from "zod";
import { router, protectedProcedure, memberProcedure } from "../trpc";
import { db } from "@/server/db";
import { IntegrationSource } from "@prisma/client";
import { cached, invalidateCache } from "utils";

export const inventoryRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          skuSearch: z.string().optional(),
          warehouseId: z.string().optional(),
          source: z.nativeEnum(IntegrationSource).optional(),
          lowStockOnly: z.boolean().optional(),
          limit: z.number().min(1).max(500).default(200),
          cursor: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const limit = input?.limit ?? 200;
      const cursor = input?.cursor;

      const skuWhere = input?.skuSearch
        ? {
            organizationId,
            OR: [
              { internalSKU: { contains: input.skuSearch, mode: "insensitive" as const } },
              { name: { contains: input.skuSearch, mode: "insensitive" as const } },
            ],
          }
        : { organizationId };

      const where = {
        sku: skuWhere,
        warehouse: { organizationId },
        ...(input?.warehouseId && { warehouseId: input.warehouseId }),
        ...(input?.source && { lastSyncSource: input.source }),
        ...(input?.lowStockOnly && { quantityAvailable: { lte: 10 } }),
      };

      const items = await db.inventory.findMany({
        where,
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: [{ sku: { internalSKU: "asc" } }, { warehouse: { code: "asc" } }],
        include: {
          sku: {
            select: {
              id: true,
              internalSKU: true,
              name: true,
              sellingPrice: true,
              targetDOH: true,
              abcClass: true,
            },
          },
          warehouse: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (items.length > limit) {
        const next = items.pop();
        nextCursor = next?.id;
      }

      return {
        items,
        nextCursor,
      };
    }),

  warehouses: protectedProcedure.query(async ({ ctx }) => {
    const organizationId = ctx.organizationId;
    if (!organizationId) {
      throw new Error("Organization context required");
    }

    return cached(`inventory:warehouses:${organizationId}`, 120, () =>
      db.warehouse.findMany({
        where: { organizationId, isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { code: "asc" },
      })
    );
  }),

  /**
   * Seed inventory rows (qty = 0) for every SKU in the catalog that
   * does not yet have an inventory record. Creates one row per SKU in
   * the first available warehouse (or a default placeholder warehouse).
   * This makes the inventory page show all catalog items immediately,
   * even before a Fynd sync has run. Real quantities are then updated
   * by the Fynd sync without touching rows seeded here.
   */
  seedFromCatalog: memberProcedure.mutation(async ({ ctx }) => {
    const organizationId = ctx.organizationId;
    if (!organizationId) {
      throw new Error("Organization context required");
    }

    // Get or create a default warehouse
    let warehouse = await db.warehouse.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { code: "asc" },
    });

    if (!warehouse) {
      warehouse = await db.warehouse.create({
        data: {
          organizationId,
          code: "DEFAULT",
          name: "Default Warehouse",
          isActive: true,
          sourceMapping: {},
        },
      });
    }

    // Find SKUs that don't yet have any inventory row in this warehouse
    const allSkus = await db.sKU.findMany({
      where: { organizationId },
      select: { id: true },
    });

    const existingInvSkuIds = await db.inventory.findMany({
      where: {
        sku: { organizationId },
        warehouseId: warehouse.id,
      },
      select: { skuId: true },
    });

    const existingSet = new Set(existingInvSkuIds.map((i) => i.skuId));
    const toCreate = allSkus.filter((s) => !existingSet.has(s.id));

    if (toCreate.length === 0) {
      return { created: 0, message: "All catalog SKUs already have inventory rows." };
    }

    // Batch-create inventory rows with qty 0
    const CHUNK = 200;
    let created = 0;
    for (let i = 0; i < toCreate.length; i += CHUNK) {
      const chunk = toCreate.slice(i, i + CHUNK);
      await db.inventory.createMany({
        data: chunk.map((s) => ({
          skuId: s.id,
          warehouseId: warehouse!.id,
          quantityOnHand: 0,
          quantityReserved: 0,
          quantityAvailable: 0,
          quantityInTransit: 0,
        })),
        skipDuplicates: true,
      });
      created += chunk.length;
    }

    await invalidateCache(`inventory:warehouses:${organizationId}`);

    return {
      created,
      warehouseCode: warehouse.code,
      message: `Created ${created} inventory rows from catalog.`,
    };
  }),
});
