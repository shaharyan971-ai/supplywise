import { z } from "zod";
import { Decimal } from "@prisma/client/runtime/library";
import { POStatus, Prisma } from "@prisma/client";
import { router, protectedProcedure, memberProcedure, adminProcedure } from "../trpc";
import { db } from "@/server/db";
import { sendPOCreatedEmail } from "@/server/email";

const purchaseOrderListInclude = {
  vendor: {
    select: { id: true, name: true, contactEmail: true },
  },
  items: {
    include: {
      sku: {
        select: { id: true, internalSKU: true, name: true },
      },
    },
  },
} satisfies Prisma.PurchaseOrderInclude;

export type PurchaseOrderListItem = Prisma.PurchaseOrderGetPayload<{
  include: typeof purchaseOrderListInclude;
}>;

export const purchaseOrderRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          vendorId: z.string().optional(),
          status: z.nativeEnum(POStatus).optional(),
          limit: z.number().min(1).max(100).default(50),
        })
        .optional()
    )
    .query(async ({ ctx, input }): Promise<{ items: PurchaseOrderListItem[] }> => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const items = await db.purchaseOrder.findMany({
        where: {
          organizationId,
          ...(input?.vendorId && { vendorId: input.vendorId }),
          ...(input?.status && { status: input.status }),
        },
        take: input?.limit ?? 50,
        orderBy: { orderDate: "desc" },
        include: purchaseOrderListInclude,
      });

      return { items };
    }),

  create: memberProcedure
    .input(
      z.object({
        vendorId: z.string(),
        expectedDate: z.date().optional(),
        items: z.array(
          z.object({
            skuId: z.string(),
            quantity: z.number().int().min(1),
            unitPrice: z.number().min(0),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      if (input.items.length === 0) {
        throw new Error("At least one item required");
      }

      const org = await db.organization.findUnique({
        where: { id: organizationId },
        select: { defaultLeadTimeDays: true },
      });

      const orderDate = new Date();
      const expectedDate =
        input.expectedDate ??
        (() => {
          const d = new Date();
          d.setDate(d.getDate() + (org?.defaultLeadTimeDays ?? 30));
          return d;
        })();

      const po = await db.purchaseOrder.create({
        data: {
          organizationId,
          vendorId: input.vendorId,
          status: POStatus.DRAFT,
          orderDate,
          expectedDate,
          items: {
            create: input.items.map((item) => ({
              skuId: item.skuId,
              quantity: item.quantity,
              unitPrice: new Decimal(item.unitPrice),
              totalPrice: new Decimal(item.quantity * item.unitPrice),
            })),
          },
        },
        include: {
          vendor: { select: { name: true, contactEmail: true } },
          items: {
            include: {
              sku: { select: { internalSKU: true, name: true } },
            },
          },
        },
      });

      const total = po.items.reduce(
        (sum, i) => sum + Number(i.totalPrice),
        0
      );
      if (po.vendor.contactEmail) {
        sendPOCreatedEmail({
          to: po.vendor.contactEmail,
          poId: po.id,
          vendorName: po.vendor.name,
          total,
          itemCount: po.items.length,
        }).catch(() => {});
      }

      return po;
    }),

  createFromReorder: memberProcedure
    .input(
      z.object({
        vendorId: z.string(),
        expectedDate: z.date().optional(),
        items: z.array(
          z.object({
            skuId: z.string(),
            quantity: z.number().int().min(1),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      if (input.items.length === 0) {
        throw new Error("At least one item required");
      }

      const skuIds = [...new Set(input.items.map((i) => i.skuId))];
      const skus = await db.sKU.findMany({
        where: { id: { in: skuIds }, organizationId },
        select: { id: true, costPrice: true },
      });

      const costBySku = new Map(skus.map((s) => [s.id, Number(s.costPrice)]));

      const org = await db.organization.findUnique({
        where: { id: organizationId },
        select: { defaultLeadTimeDays: true },
      });

      const orderDate = new Date();
      const expectedDate =
        input.expectedDate ??
        (() => {
          const d = new Date();
          d.setDate(d.getDate() + (org?.defaultLeadTimeDays ?? 30));
          return d;
        })();

      const poItems = input.items.map((item) => {
        const unitPrice = costBySku.get(item.skuId) ?? 0;
        return {
          skuId: item.skuId,
          quantity: item.quantity,
          unitPrice: new Decimal(unitPrice),
          totalPrice: new Decimal(item.quantity * unitPrice),
        };
      });

      const po = await db.purchaseOrder.create({
        data: {
          organizationId,
          vendorId: input.vendorId,
          status: POStatus.DRAFT,
          orderDate,
          expectedDate,
          items: {
            create: poItems,
          },
        },
        include: {
          vendor: { select: { name: true, contactEmail: true } },
          items: {
            include: {
              sku: { select: { internalSKU: true, name: true } },
            },
          },
        },
      });

      const total = po.items.reduce(
        (sum, i) => sum + Number(i.totalPrice),
        0
      );
      if (po.vendor.contactEmail) {
        sendPOCreatedEmail({
          to: po.vendor.contactEmail,
          poId: po.id,
          vendorName: po.vendor.name,
          total,
          itemCount: po.items.length,
        }).catch(() => {});
      }

      return po;
    }),

  updateStatus: adminProcedure
    .input(
      z.object({
        id: z.string(),
        status: z.nativeEnum(POStatus),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      return db.purchaseOrder.update({
        where: {
          id: input.id,
          organizationId,
        },
        data: { status: input.status },
      });
    }),
});
