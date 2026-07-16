import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import { db } from "@/server/db";
import { OrderStatus } from "@prisma/client";
import { classifyABC } from "utils";

/**
 * Builds or rebuilds DemandHistory from Order/OrderItem data.
 * - DELIVERED orders → salesQuantity
 * - RETURNED orders → returnQuantity
 * Aggregates by (organizationId, skuId, warehouseId, date).
 */
export const demandRouter = router({
  buildDemandHistory: protectedProcedure
    .input(
      z
        .object({
          fromDate: z.string().datetime().optional(),
          toDate: z.string().datetime().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const fromDate = input?.fromDate ? new Date(input.fromDate) : undefined;
      const toDate = input?.toDate ? new Date(input.toDate) : undefined;

      const orderWhere = {
        organizationId,
        orderStatus: { in: [OrderStatus.DELIVERED, OrderStatus.RETURNED] as OrderStatus[] },
        ...(fromDate && { orderDate: { gte: fromDate } }),
        ...(toDate && { orderDate: { lte: toDate } }),
      };

      const orders = await db.order.findMany({
        where: orderWhere,
        include: { items: true },
      });

      const aggregated = new Map<string, { sales: number; returns: number }>();

      const AGGREGATE_WAREHOUSE = "__AGGREGATE__";

      for (const order of orders) {
        const dateKey = order.orderDate.toISOString().slice(0, 10);
        const warehouseId = order.warehouseId ?? AGGREGATE_WAREHOUSE;

        for (const item of order.items) {
          const key = `${item.skuId}|${warehouseId}|${dateKey}`;
          const current = aggregated.get(key) ?? { sales: 0, returns: 0 };

          if (order.orderStatus === OrderStatus.DELIVERED) {
            current.sales += item.quantity;
          } else if (order.orderStatus === OrderStatus.RETURNED) {
            current.returns += item.quantity;
          }
          aggregated.set(key, current);
        }
      }

      let upserted = 0;
      for (const [key, { sales, returns }] of aggregated) {
        const parts = key.split("|");
        const skuId = parts[0]!;
        const whId = parts[1] ?? AGGREGATE_WAREHOUSE;
        const dateStr = parts[2]!;
        const warehouseId = whId === AGGREGATE_WAREHOUSE ? AGGREGATE_WAREHOUSE : whId;
        const date = new Date(dateStr + "T00:00:00.000Z");

        await db.demandHistory.upsert({
          where: {
            skuId_warehouseId_date: {
              skuId,
              warehouseId,
              date,
            },
          },
          create: {
            organizationId,
            skuId,
            warehouseId,
            date,
            salesQuantity: sales,
            returnQuantity: returns,
          },
          update: {
            salesQuantity: sales,
            returnQuantity: returns,
          },
        });
        upserted++;
      }

      return { upserted, ordersProcessed: orders.length };
    }),

  runABCClassification: protectedProcedure
    .input(
      z
        .object({
          fromDate: z.string().datetime().optional(),
          toDate: z.string().datetime().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const fromDate = input?.fromDate ? new Date(input.fromDate) : undefined;
      const toDate = input?.toDate ? new Date(input.toDate) : undefined;

      const orderWhere = {
        organizationId,
        orderStatus: OrderStatus.DELIVERED,
        ...(fromDate && { orderDate: { gte: fromDate } }),
        ...(toDate && { orderDate: { lte: toDate } }),
      };

      const orders = await db.order.findMany({
        where: orderWhere,
        include: { items: true },
      });

      const revenueBySku = new Map<string, number>();
      for (const order of orders) {
        for (const item of order.items) {
          const current = revenueBySku.get(item.skuId) ?? 0;
          revenueBySku.set(item.skuId, current + Number(item.totalPrice));
        }
      }

      const skuRevenues = Array.from(revenueBySku.entries()).map(([skuId, revenue]) => ({
        skuId,
        revenue,
      }));

      const allSkus = await db.sKU.findMany({
        where: { organizationId },
        select: { id: true },
      });

      for (const sku of allSkus) {
        if (!revenueBySku.has(sku.id)) {
          skuRevenues.push({ skuId: sku.id, revenue: 0 });
        }
      }

      const classifications = classifyABC(skuRevenues);
      const now = new Date();

      let updated = 0;
      for (const [skuId, abcClass] of classifications) {
        await db.sKU.update({
          where: { id: skuId },
          data: {
            abcClass: abcClass as "A" | "B" | "C",
            abcLastCalculated: now,
          },
        });
        updated++;
      }

      return {
        updated,
        classified: {
          A: Array.from(classifications.values()).filter((c) => c === "A").length,
          B: Array.from(classifications.values()).filter((c) => c === "B").length,
          C: Array.from(classifications.values()).filter((c) => c === "C").length,
        },
      };
    }),
});
