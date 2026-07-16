import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import { db } from "@/server/db";
import { IntegrationSource, OrderStatus } from "@prisma/client";

export const orderRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          orderStatus: z.nativeEnum(OrderStatus).optional(),
          source: z.nativeEnum(IntegrationSource).optional(),
          dateFrom: z.string().optional(),
          dateTo: z.string().optional(),
          search: z.string().optional(),
          limit: z.number().min(1).max(100).default(50),
          offset: z.number().min(0).default(0),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const where: {
        organizationId: string;
        orderStatus?: OrderStatus;
        source?: IntegrationSource;
        orderDate?: { gte?: Date; lte?: Date };
        OR?: Array<{ orderNumber?: { contains: string; mode: "insensitive" }; customerEmail?: { contains: string; mode: "insensitive" } }>;
      } = {
        organizationId,
      };

      if (input?.orderStatus) {
        where.orderStatus = input.orderStatus;
      }
      if (input?.source) {
        where.source = input.source;
      }
      if (input?.dateFrom || input?.dateTo) {
        where.orderDate = {};
        if (input.dateFrom) {
          const d = new Date(input.dateFrom);
          d.setHours(0, 0, 0, 0);
          where.orderDate.gte = d;
        }
        if (input.dateTo) {
          const d = new Date(input.dateTo);
          d.setHours(23, 59, 59, 999);
          where.orderDate.lte = d;
        }
      }
      if (input?.search?.trim()) {
        const term = input.search.trim();
        where.OR = [
          { orderNumber: { contains: term, mode: "insensitive" } },
          { customerEmail: { contains: term, mode: "insensitive" } },
        ];
      }

      const [items, total] = await Promise.all([
        db.order.findMany({
          where,
          take: input?.limit ?? 50,
          skip: input?.offset ?? 0,
          orderBy: { orderDate: "desc" },
          include: {
            items: {
              include: {
                sku: {
                  select: { id: true, internalSKU: true, name: true },
                },
              },
            },
          },
        }),
        db.order.count({ where }),
      ]);

      return { items, total };
    }),

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const order = await db.order.findFirst({
        where: {
          id: input.id,
          organizationId,
        },
        include: {
          items: {
            include: {
              sku: {
                select: { id: true, internalSKU: true, name: true },
              },
            },
          },
        },
      });

      return order;
    }),
});
