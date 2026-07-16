import { env } from "@/env.mjs";
import { db } from "@/server/db";
import { logger } from "utils";
import { Redis } from "@upstash/redis";
import {
  IntegrationSource,
  IntegrationStatus,
  Prisma,
  SyncStatus,
} from "@prisma/client";
import { FyndClient, getKonnectAccessToken, evictKonnectToken } from "integrations";
import {
  FYND_ORDER_STATUS_MAP,
  FYND_PAYMENT_TYPE_MAP,
  type FyndShipmentResponse,
  type FyndListingsResponse,
  type FyndListingItem,
  type FyndListingsCountResponse,
  type FyndActionResponse,
  type FyndPriceUpdateItem,
  type FyndInventoryUpdateItem,
  type FyndCancelOrderItem,
  type FyndConfirmOrderItem,
  type FyndInvoiceUpdateItem,
  type FyndAwbUpdateItem,
  FyndKonnectCredentialsSchema,
} from "types";
import { encryptCredentials, decryptCredentials } from "utils";
import { z } from "zod";
import { memberProcedure, adminProcedure, protectedProcedure, router } from "../../trpc";
import { findSkuBySourceMapping } from "@/lib/sku-lookup";


const mapFyndStatus = (
  fyndStatus: string
):
  | "CREATED"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED" => {
  const normalized = String(fyndStatus).toLowerCase().replace(/-/g, "_");
  return (FYND_ORDER_STATUS_MAP[normalized] ?? "CREATED") as
    | "CREATED"
    | "CONFIRMED"
    | "PROCESSING"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "RETURNED";
};

const mapFyndPayment = (fyndPayment: string): "COD" | "PREPAID" | "CREDIT" => {
  const normalized = String(fyndPayment).toLowerCase();
  return (FYND_PAYMENT_TYPE_MAP[normalized] ?? "PREPAID") as
    | "COD"
    | "PREPAID"
    | "CREDIT";
};

// FIX 2: Redis rate limiter
const redis = env.UPSTASH_REDIS_URL && env.UPSTASH_REDIS_TOKEN
  ? new Redis({
      url: env.UPSTASH_REDIS_URL,
      token: env.UPSTASH_REDIS_TOKEN,
    })
  : undefined;

function createFyndClient(
  credentials: z.infer<typeof FyndKonnectCredentialsSchema>,
  baseUrl = env.FYND_API_URL
) {
  const isSandbox = baseUrl.includes("uat") || baseUrl.includes("sandbox");
  const useStaticToken = isSandbox && !!env.SANDBOX_ACCESS_TOKEN;

  return new FyndClient({
    baseUrl,
    accessToken: useStaticToken ? env.SANDBOX_ACCESS_TOKEN : undefined,
    getAccessToken: useStaticToken
      ? undefined
      : () =>
          getKonnectAccessToken({
            baseUrl,
            username: credentials.username,
            password: credentials.password,
          }).then((res) => res.accessToken),
    redis,
  });
}

async function executeInventorySync(params: {
  organizationId: string;
  integrationId: string;
  syncLogId: string;
  credentials: any;
  autoMap: boolean;
}) {
  const { organizationId, integrationId, syncLogId, credentials, autoMap } = params;

  // Evict cached token to force auto-refresh before sync
  try {
    const baseUrlClean = env.FYND_API_URL.replace(/\/$/, "");
    evictKonnectToken(baseUrlClean, credentials.username);
  } catch (e) {
    logger.error({ err: e }, "Failed to evict cached token");
  }

  const client = createFyndClient(credentials, env.FYND_API_URL);

  let processed = 0;
  let failed = 0;
  let skusCreated = 0;
  const unmappedSkus = new Set<string>();

  console.log(`\n🚀 [executeInventorySync] START`);
  console.log(`   orgId: ${organizationId}`);
  console.log(`   syncLogId: ${syncLogId}`);
  console.log(`   autoMap: ${autoMap}`);

  try {
    // 1. Fetch total count: always query listings count from API for accurate scanning progress
    let totalCount = 0;
    try {
      const countRes = (await client.getListingsCount()) as FyndListingsCountResponse;
      totalCount = countRes?.data?.listing_count ?? 0;
      console.log(`   📊 Total listings in sandbox from API: ${totalCount}`);
    } catch (e) {
      logger.error({ err: e }, "Failed to get listings count");
      console.log(`   ❌ Failed to get listings count`);
    }

    if (totalCount === 0) {
      const catalogCount = await db.sKU.count({ where: { organizationId } });
      totalCount = catalogCount || 100;
    }

    // Store total count in SyncLog errorDetails so client progress bar knows the max
    await db.syncLog.update({
      where: { id: syncLogId },
      data: {
        errorDetails: { total: totalCount }
      }
    });

    // 2. Cache warehouses in memory once
    const warehouseCache = new Map<string, any>();
    const existingWarehouses = await db.warehouse.findMany({
      where: { organizationId }
    });
    for (const w of existingWarehouses) {
      warehouseCache.set(w.code, w);
    }
    console.log(`   🏭 Cached ${warehouseCache.size} existing warehouses`);

    const pageSize = 100;
    let scanned = 0;

    // Local helper to process items from a single listing page
    const processPageOfItems = async (rawItems: FyndListingItem[], pageNo: number) => {
      let pageAutoMapped = 0;
      let pageProcessed = 0;
      let pageFailed = 0;
      const upsertPromises: any[] = [];

      // Batch SKU lookups for the page
      const pageSkuIds = Array.from(
        new Set(rawItems.map(item => String(item.sku ?? "unknown")).filter(id => id !== "unknown"))
      );

      // Primary lookup: by internalSKU
      const skusInDb = await db.sKU.findMany({
        where: {
          organizationId,
          internalSKU: { in: pageSkuIds }
        }
      });

      const skuByInternal = new Map<string, any>();
      for (const s of skusInDb) {
        skuByInternal.set(s.internalSKU, s);
        const fyndMapped = (s.sourceMapping as Record<string, string> | null)?.["fynd"];
        if (fyndMapped) {
          skuByInternal.set(fyndMapped.toUpperCase(), s);
          skuByInternal.set(fyndMapped.toLowerCase(), s);
          skuByInternal.set(fyndMapped, s);
        }
      }

      // Secondary lookup: find any remaining unmapped IDs via sourceMapping.fynd
      const missingIds = pageSkuIds.filter(
        id => !skuByInternal.has(id) && !skuByInternal.has(id.toUpperCase()) && !skuByInternal.has(id.toLowerCase())
      );
      if (missingIds.length > 0) {
        const mappedSkus = await db.sKU.findMany({
          where: {
            organizationId,
            AND: [
              { sourceMapping: { not: {} } }
            ]
          },
          select: { id: true, internalSKU: true, sourceMapping: true, name: true, costPrice: true, sellingPrice: true, leadTimeDays: true, moq: true, safetyStockDays: true, targetDOH: true, abcClass: true, description: true, category: true, brand: true, organizationId: true, createdAt: true, updatedAt: true }
        });
        for (const s of mappedSkus) {
          const fyndMapped = (s.sourceMapping as Record<string, string> | null)?.["fynd"];
          if (fyndMapped) {
            skuByInternal.set(fyndMapped.toUpperCase(), s);
            skuByInternal.set(fyndMapped.toLowerCase(), s);
            skuByInternal.set(fyndMapped, s);
          }
        }
      }

      for (const item of rawItems) {
        const skuId = String(item.sku ?? "unknown");
        if (skuId === "unknown") continue;

        try {
          const locationId = String(item.location_id ?? "FYND_DEFAULT");
          const quantity = Number(item.quantity ?? 0);

          // Get warehouse from cache or upsert
          let warehouseForItem = warehouseCache.get(locationId);
          if (!warehouseForItem) {
            warehouseForItem = await db.warehouse.upsert({
              where: {
                organizationId_code: { organizationId, code: locationId },
              },
              create: {
                organizationId,
                code: locationId,
                name: `Fynd ${locationId}`,
                sourceMapping: { fynd: locationId },
              },
              update: {},
            });
            warehouseCache.set(locationId, warehouseForItem);
          }

          // Get SKU from local page map — try exact, then uppercase, then lowercase
          let sku = skuByInternal.get(skuId)
            ?? skuByInternal.get(skuId.toUpperCase())
            ?? skuByInternal.get(skuId.toLowerCase());

          // Auto-Mapping: if SKU not found and autoMap is true, create/upsert in Catalog
          if (!sku && autoMap) {
            try {
              sku = await db.sKU.upsert({
                where: {
                  organizationId_internalSKU: { organizationId, internalSKU: skuId },
                },
                create: {
                  organizationId,
                  internalSKU: skuId,
                  name: `Fynd Product ${skuId}`,
                  costPrice: new Prisma.Decimal(item.mrp ?? item.esp ?? 0),
                  sellingPrice: new Prisma.Decimal(item.esp ?? 0),
                  leadTimeDays: 30,
                  sourceMapping: { fynd: skuId },
                  abcClass: "C",
                },
                update: {},
              });
              skuByInternal.set(skuId, sku);
              skusCreated++;
              pageAutoMapped++;
            } catch (createErr) {
              console.log(`   ❌ SKU upsert failed for "${skuId}":`, createErr instanceof Error ? createErr.message : createErr);
              unmappedSkus.add(skuId);
              failed++;
              pageFailed++;
              continue;
            }
          }

          if (!sku) {
            unmappedSkus.add(skuId);
            continue;
          }

          // Push inventory upsert promise to batch array
          const quantityAvailable = Math.max(0, quantity);
          upsertPromises.push(
            db.inventory.upsert({
              where: {
                skuId_warehouseId: {
                  skuId: sku.id,
                  warehouseId: warehouseForItem.id,
                },
              },
              create: {
                skuId: sku.id,
                warehouseId: warehouseForItem.id,
                quantityOnHand: quantityAvailable,
                quantityReserved: 0,
                quantityAvailable: quantityAvailable,
                quantityInTransit: 0,
                lastSyncSource: IntegrationSource.FYND_OMS,
                lastSyncAt: new Date(),
              },
              update: {
                quantityOnHand: quantityAvailable,
                quantityAvailable: quantityAvailable,
                lastSyncSource: IntegrationSource.FYND_OMS,
                lastSyncAt: new Date(),
              },
            })
          );

          processed++;
          pageProcessed++;
        } catch (err) {
          failed++;
          pageFailed++;
          console.log(`   ❌ Item error for SKU "${skuId}":`, err instanceof Error ? err.message : err);
        }
      }

      // Batch execute the inventory upserts in transaction
      if (upsertPromises.length > 0) {
        try {
          await db.$transaction(upsertPromises);
        } catch (err) {
          console.log(`   ❌ Prisma inventory batch transaction failed:`, err instanceof Error ? err.message : err);
          logger.error({ err }, "Prisma inventory batch transaction failed");
          failed += upsertPromises.length;
          processed -= upsertPromises.length;
          pageFailed += upsertPromises.length;
          pageProcessed -= upsertPromises.length;
        }
      }

      console.log(`   📄 Page ${pageNo} done: processed=${pageProcessed}, autoMapped=${pageAutoMapped}, failed=${pageFailed}, unmapped=${unmappedSkus.size}`);
    };

    // --- Page 1 Fetch ---
    console.log(`\n   📄 Page 1: fetching...`);
    const firstResponse = (await client.getListings({
      page_no: 1,
      page_size: pageSize,
    })) as FyndListingsResponse;

    const firstRawItems: FyndListingItem[] = Array.isArray(firstResponse?.data)
      ? firstResponse.data
      : Array.isArray(firstResponse?.items)
        ? firstResponse.items!
        : [];

    console.log(`   📄 Page 1: got ${firstRawItems.length} items`);
    scanned += firstRawItems.length;

    if (firstRawItems.length > 0) {
      await processPageOfItems(firstRawItems, 1);
    }

    // Update progress log
    await db.syncLog.update({
      where: { id: syncLogId },
      data: {
        recordsProcessed: scanned,
        recordsFailed: failed,
        errorDetails: {
          total: totalCount,
          skusCreated,
          unmappedSkus: Array.from(unmappedSkus),
        }
      }
    });

    // --- Concurrent fetching for remaining pages ---
    if (firstRawItems.length === pageSize && totalCount > pageSize) {
      const totalPages = Math.ceil(totalCount / pageSize);
      const remainingPages: number[] = [];
      for (let p = 2; p <= totalPages; p++) {
        remainingPages.push(p);
      }

      const concurrency = 8; // Fetch 8 pages at a time in parallel
      for (let i = 0; i < remainingPages.length; i += concurrency) {
        const batch = remainingPages.slice(i, i + concurrency);
        console.log(`\n   🚀 Fetching batch pages in parallel: ${batch.join(", ")}`);

        const results = await Promise.all(
          batch.map(async (pageNo) => {
            try {
              const res = await client.getListings({
                page_no: pageNo,
                page_size: pageSize,
              }) as FyndListingsResponse;
              return {
                pageNo,
                items: Array.isArray(res?.data)
                  ? res.data
                  : Array.isArray(res?.items)
                    ? res.items!
                    : []
              };
            } catch (e) {
              console.log(`   ❌ Error fetching page ${pageNo}:`, e instanceof Error ? e.message : e);
              return { pageNo, items: [] };
            }
          })
        );

        // Process batch results sequentially to prevent DB transaction deadlocks
        for (const r of results) {
          scanned += r.items.length;
          if (r.items.length > 0) {
            await processPageOfItems(r.items, r.pageNo);
          }
        }

        // Update progress log after each batch completes
        await db.syncLog.update({
          where: { id: syncLogId },
          data: {
            recordsProcessed: Math.min(totalCount, scanned),
            recordsFailed: failed,
            errorDetails: {
              total: totalCount,
              skusCreated,
              unmappedSkus: Array.from(unmappedSkus),
            }
          }
        });
      }
    }

    console.log(`\n✅ [executeInventorySync] COMPLETE`);
    console.log(`   processed: ${processed}`);
    console.log(`   failed: ${failed}`);
    console.log(`   skusCreated: ${skusCreated}`);
    console.log(`   unmapped: ${unmappedSkus.size}`);

    // Final SyncLog Update
    const finalStatus = failed === 0 ? SyncStatus.SUCCESS : SyncStatus.PARTIAL_SUCCESS;
    await db.syncLog.update({
      where: { id: syncLogId },
      data: {
        status: finalStatus,
        recordsProcessed: totalCount,
        recordsFailed: failed,
        errorDetails: {
          total: totalCount,
          skusCreated,
          unmappedSkus: Array.from(unmappedSkus),
        },
        completedAt: new Date(),
      },
    });

    const lastSyncError = failed > 0
      ? `Inventory sync had errors: ${failed} items failed.`
      : null;

    await db.integration.update({
      where: { id: integrationId },
      data: {
        lastSyncAt: new Date(),
        lastSyncStatus: finalStatus,
        lastSyncError,
      },
    });

    return {
      processed,
      failed,
      syncLogId,
      unmappedCount: unmappedSkus.size,
      unmappedSkus: Array.from(unmappedSkus),
    };
  } catch (err) {
    console.log(`\n❌ [executeInventorySync] FATAL ERROR:`, err instanceof Error ? err.message : err);
    logger.error({ err, processed, failed }, "Fynd syncInventory failed");
    
    await db.integration.update({
      where: { id: integrationId },
      data: {
        lastSyncAt: new Date(),
        lastSyncStatus: SyncStatus.FAILED,
        lastSyncError: err instanceof Error ? err.message : "Unknown Fynd inventory sync error",
      },
    });

    await db.syncLog.update({
      where: { id: syncLogId },
      data: {
        status: SyncStatus.FAILED,
        recordsProcessed: processed,
        recordsFailed: failed,
        errorDetails: {
          message: err instanceof Error ? err.message : "Unknown error",
          total: 0,
          skusCreated,
          unmappedSkus: Array.from(unmappedSkus),
        },
        completedAt: new Date(),
      },
    });
    throw err;
  }
}

export const fyndRouter = router({
  connect: adminProcedure
    .input(
      z.object({
        username: z.string().min(1),
        password: z.string().min(1),
        locations: z
          .array(
            z.object({
              locationId: z.string().min(1),
              warehouseCode: z.string().min(1),
            })
          )
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const existing = await db.integration.findFirst({
        where: {
          organizationId,
          source: IntegrationSource.FYND_OMS,
        },
      });

      const plainCredentials = {
        mode: "location" as const,
        username: input.username,
        password: input.password,
        locations: input.locations,
      };

      const data = {
        organizationId,
        source: IntegrationSource.FYND_OMS,
        credentials: encryptCredentials(
          plainCredentials,
          env.CREDENTIALS_ENCRYPTION_KEY
        ),
        status: IntegrationStatus.ACTIVE,
      };

      if (existing) {
        return db.integration.update({
          where: { id: existing.id },
          data: {
            credentials: data.credentials as unknown as Prisma.InputJsonValue,
            status: data.status,
            lastSyncError: null,
          },
        });
      }

      return db.integration.create({
        data: {
          ...data,
          credentials: data.credentials as unknown as Prisma.InputJsonValue,
        },
      });
    }),

  disconnect: adminProcedure.mutation(async ({ ctx }) => {
    const organizationId = ctx.organizationId;
    if (!organizationId) {
      throw new Error("Organization context required");
    }

    const integration = await db.integration.findFirst({
      where: {
        organizationId,
        source: IntegrationSource.FYND_OMS,
      },
    });

    if (!integration) {
      return { success: true };
    }

    await db.integration.update({
      where: { id: integration.id },
      data: { status: IntegrationStatus.DISCONNECTED },
    });

    return { success: true };
  }),

  syncOrders: memberProcedure
    .input(
      z
        .object({
          dateRange: z
            .object({
              from: z.string().datetime().optional(),
              to: z.string().datetime().optional(),
            })
            .optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const integration = await db.integration.findFirst({
        where: {
          organizationId,
          source: IntegrationSource.FYND_OMS,
          status: IntegrationStatus.ACTIVE,
        },
      });

      if (!integration) {
        throw new Error("Fynd integration not configured");
      }

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );

      // Evict cached token to force auto-refresh before sync
      try {
        const baseUrlClean = env.FYND_API_URL.replace(/\/$/, "");
        evictKonnectToken(baseUrlClean, credentials.username);
      } catch (e) {
        logger.error({ err: e }, "Failed to evict cached token");
      }

      const client = createFyndClient(credentials, env.FYND_API_URL);

      const syncLog = await db.syncLog.create({
        data: {
          integrationId: integration.id,
          dataType: "orders",
          status: SyncStatus.PARTIAL_SUCCESS,
          recordsProcessed: 0,
          recordsFailed: 0,
        },
      });

      let processed = 0;
      let failed = 0;
      const unmappedSkus = new Set<string>();

      const toFyndDate = (iso?: string): string | undefined => {
        if (!iso) return undefined;
        const d = new Date(iso);
        const day = String(d.getDate()).padStart(2, "0");
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
      };

      const ORDER_STATUSES = [
        "CREATED",
        "CONFIRMED",
        "PROCESSING",
        "COMPLETED",
        "TRANSIT",
        "HANDED_OVER_TO_CUSTOMER",
        "DELIVERED",
      ] as const;
      const pageSize = 50;
      const seenOrderIds = new Set<string>();

      try {
        const allShipments: FyndShipmentResponse[] = [];

        for (const orderStatus of ORDER_STATUSES) {
          let page = 0;
          let hasMore = true;
          while (hasMore) {
            const response = (await client.getShipments({
              orderStatus,
              orderDateFrom: toFyndDate(input?.dateRange?.from),
              orderDateTo: toFyndDate(input?.dateRange?.to),
              pageNumber: page,
              pageSize,
            })) as
              | FyndShipmentResponse[]
              | { items?: FyndShipmentResponse[]; data?: FyndShipmentResponse[] };

            const batch = Array.isArray(response)
              ? response
              : Array.isArray(response?.items)
                ? response.items
                : Array.isArray(response?.data)
                  ? response.data
                  : [];
            const list = Array.isArray(batch) ? batch : [batch as FyndShipmentResponse];

            for (const s of list) {
              const id = String(
                (s as Record<string, unknown>).id ??
                  (s as Record<string, unknown>).forwardId ??
                  ""
              );
              if (id && !seenOrderIds.has(id)) {
                seenOrderIds.add(id);
                allShipments.push(s);
              }
            }
            hasMore = list.length >= pageSize;
            page += 1;
          }
        }

        for (const order of allShipments) {
          try {
            const orderData = order as Record<string, unknown>;
            const externalOrderId = String(
              orderData.id ??
                orderData.forwardId ??
                orderData.marketplaceOrderId ??
                orderData.order_id ??
                orderData.shipment_id ??
                crypto.randomUUID()
            );
            const orderNumber = String(
              orderData.marketplaceOrderId ??
                orderData.order_number ??
                orderData.order_id ??
                externalOrderId
            );
            const orderDate = (orderData.orderDate ?? orderData.order_date)
              ? new Date(String(orderData.orderDate ?? orderData.order_date))
              : new Date();
            const channel = String(
              orderData.orderingChannel ?? orderData.channel ?? "FYND"
            );
            const orderPrice = orderData.orderPrice as
              | { orderTotalAmount?: number; total?: number }
              | undefined;
            const totalAmount = Number(
              orderPrice?.orderTotalAmount ??
                orderPrice?.total ??
                orderData.total ??
                orderData.total_amount ??
                0
            );
            const orderStatus = mapFyndStatus(
              String(
                orderData.orderStatus ??
                  orderData.status ??
                  orderData.order_status ??
                  "created"
              )
            );
            const paymentType = mapFyndPayment(
              String(
                orderData.paymentType ??
                  orderData.payment_type ??
                  orderData.payment_method ??
                  "prepaid"
              )
            );

            const existingOrder = await db.order.upsert({
              where: {
                organizationId_source_externalOrderId: {
                  organizationId,
                  source: IntegrationSource.FYND_OMS,
                  externalOrderId,
                },
              },
              create: {
                organizationId,
                source: IntegrationSource.FYND_OMS,
                externalOrderId,
                orderNumber,
                orderDate,
                channel,
                totalAmount,
                currency: "USD",
                paymentType,
                orderStatus,
              },
              update: {
                orderStatus,
                totalAmount,
              },
            });

             const items = (orderData.orderItems ??
              orderData.items ??
              orderData.line_items ??
              []) as Array<Record<string, unknown>>;
            const activeSkuIds: string[] = [];

            for (const item of items) {
              const productIds = item.productIdentifiers as
                | { sku_code?: string; ean?: string }
                | undefined;
              const skuId = String(
                item.sku ??
                  productIds?.sku_code ??
                  productIds?.ean ??
                  item.sku_id ??
                  item.product_id ??
                  item.identifier ??
                  "unknown"
              );
              const quantity = Number(item.quantity ?? 1);
              const itemPrice = item.orderItemPrice as
                | { totalItemPrice?: number; totalMarkedPrice?: number }
                | undefined;
              const unitPrice = Number(
                itemPrice?.totalItemPrice ??
                  itemPrice?.totalMarkedPrice ??
                  item.price ??
                  item.unit_price ??
                  0
              );
              const totalPrice = unitPrice * quantity;

              {
                let sku =
                  await findSkuBySourceMapping({
                    organizationId,
                    source: IntegrationSource.FYND_OMS,
                    externalSkuId: skuId,
                  });
                if (!sku) {
                  sku = await db.sKU.findFirst({
                    where: { organizationId, internalSKU: skuId },
                  });
                }
                if (!sku) {
                  unmappedSkus.add(skuId);
                  continue;
                }
                activeSkuIds.push(sku.id);
                const existingItem = await db.orderItem.findFirst({
                  where: { orderId: existingOrder.id, skuId: sku.id },
                });
                if (existingItem) {
                  await db.orderItem.update({
                    where: { id: existingItem.id },
                    data: { quantity, unitPrice, totalPrice },
                  });
                } else {
                  await db.orderItem.create({
                    data: {
                      orderId: existingOrder.id,
                      skuId: sku.id,
                      quantity,
                      unitPrice,
                      totalPrice,
                    },
                  });
                }
              }
            }

            // Reconcile database OrderItems: delete any stored items that are no longer part of this shipment payload
            await db.orderItem.deleteMany({
              where: {
                orderId: existingOrder.id,
                ...(activeSkuIds.length > 0
                  ? {
                      skuId: {
                        notIn: activeSkuIds,
                      },
                    }
                  : {}),
              },
            });

            processed++;
          } catch (err) {
            failed++;
            logger.error({ err }, "Fynd order sync item error");
          }
        }

        await db.syncLog.update({
          where: { id: syncLog.id },
          data: {
            status:
              failed === 0 ? SyncStatus.SUCCESS : SyncStatus.PARTIAL_SUCCESS,
            recordsProcessed: processed,
            recordsFailed: failed,
            errorDetails:
              unmappedSkus.size > 0
                ? { unmappedSkus: Array.from(unmappedSkus) }
                : undefined,
            completedAt: new Date(),
          },
        });

        return {
          processed,
          failed,
          syncLogId: syncLog.id,
          unmappedCount: unmappedSkus.size,
          unmappedSkus: Array.from(unmappedSkus),
        };
      } catch (err) {
        logger.error({ err, processed, failed }, "Fynd syncOrders failed");
        await db.syncLog.update({
          where: { id: syncLog.id },
          data: {
            status: SyncStatus.FAILED,
            recordsProcessed: processed,
            recordsFailed: failed,
            errorDetails: err instanceof Error ? { message: err.message } : {},
            completedAt: new Date(),
          },
        });
        throw err;
      }
    }),



  getSyncProgress: protectedProcedure
    .input(
      z.object({
        syncLogId: z.string().min(1),
      })
    )
    .query(async ({ input }) => {
      const syncLog = await db.syncLog.findUnique({
        where: { id: input.syncLogId },
      });

      if (!syncLog) {
        throw new Error("Sync log not found");
      }

      const errorDetails = syncLog.errorDetails as Record<string, any> | null;
      const total = errorDetails?.total ?? 0;
      const unmappedSkus = errorDetails?.unmappedSkus ?? [];
      const unmappedCount = syncLog.dataType === "orders" ? unmappedSkus.length : 0;

      return {
        id: syncLog.id,
        dataType: syncLog.dataType,
        status: syncLog.status,
        recordsProcessed: syncLog.recordsProcessed,
        recordsFailed: syncLog.recordsFailed,
        total,
        unmappedCount,
        unmappedSkus: syncLog.dataType === "orders" ? unmappedSkus : [],
        completedAt: syncLog.completedAt,
      };
    }),

  syncInventory: memberProcedure
    .input(
      z
        .object({
          locationId: z.string().optional(),
          autoMap: z.boolean().optional(),
          async: z.boolean().optional(),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const integration = await db.integration.findFirst({
        where: {
          organizationId,
          source: IntegrationSource.FYND_OMS,
          status: IntegrationStatus.ACTIVE,
        },
      });

      if (!integration) {
        throw new Error("Fynd integration not configured");
      }

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );

      const syncLog = await db.syncLog.create({
        data: {
          integrationId: integration.id,
          dataType: "inventory",
          status: SyncStatus.PARTIAL_SUCCESS,
          recordsProcessed: 0,
          recordsFailed: 0,
        },
      });

      if (input?.async) {
        // Run in background (async)
        void executeInventorySync({
          organizationId,
          integrationId: integration.id,
          syncLogId: syncLog.id,
          credentials,
          autoMap: !!input?.autoMap,
        }).catch((err) => {
          logger.error({ err }, "Background inventory sync failed");
        });

        return {
          processed: 0,
          failed: 0,
          syncLogId: syncLog.id,
          unmappedCount: 0,
          unmappedSkus: [],
          async: true,
        };
      } else {
        // Run synchronously to completion
        return executeInventorySync({
          organizationId,
          integrationId: integration.id,
          syncLogId: syncLog.id,
          credentials,
          autoMap: !!input?.autoMap,
        });
      }
    }),
  getListingsCount: protectedProcedure.query(async ({ ctx }) => {
    const organizationId = ctx.organizationId;
    if (!organizationId) throw new Error("Organization context required");

    const integration = await db.integration.findFirst({
      where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
    });
    if (!integration) throw new Error("Fynd integration not configured");

    const credentials = FyndKonnectCredentialsSchema.parse(
      decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
    );
    const client = createFyndClient(credentials, env.FYND_API_URL);

    const res = (await client.getListingsCount()) as FyndListingsCountResponse;
    return { listingCount: res?.data?.listing_count ?? 0 };
  }),

  /**
   * PUT /ims/v3/price
   * Updates ESP (effective selling price) and MRP for SKU+location pairs on Fynd.
   * Admin-only — changing prices is a sensitive operation.
   */
  updatePrice: adminProcedure
    .input(
      z.array(
        z.object({
          location_id: z.string().min(1),
          sku: z.string().min(1),
          esp: z.number().positive(),
          mrp: z.number().positive(),
          currency: z.string().default("INR"),
        })
      ).min(1)
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const items: FyndPriceUpdateItem[] = input.map((i) => ({
        location_id: i.location_id,
        sku: i.sku,
        esp: i.esp,
        mrp: i.mrp,
        currency: i.currency,
      }));

      const res = (await client.updatePrice(items)) as FyndActionResponse;
      logger.info({ organizationId, count: items.length }, "Fynd price update sent");
      return {
        payloadCount: res?.payloadCount ?? res?.data?.payload_count ?? items.length,
        successCount: res?.successCount ?? res?.data?.success_count ?? 0,
        failedCount: res?.failedCount ?? res?.data?.failed_count ?? 0,
        errors: res?.errors ?? res?.data?.errors ?? [],
      };
    }),

  /**
   * PUT /ims/v3/inventory
   * Pushes local inventory quantities to Fynd (outbound sync).
   */
  pushInventory: memberProcedure
    .input(
      z.array(
        z.object({
          sku: z.string().min(1),
          quantity: z.number().int().min(0),
          location_id: z.string().min(1),
        })
      ).min(1)
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const items: FyndInventoryUpdateItem[] = input.map((i) => ({
        sku: i.sku,
        quantity: i.quantity,
        location_id: i.location_id,
      }));

      const res = (await client.pushInventory(items)) as FyndActionResponse;
      logger.info({ organizationId, count: items.length }, "Fynd inventory push sent");
      return {
        payloadCount: res?.payloadCount ?? res?.data?.payload_count ?? items.length,
        successCount: res?.successCount ?? res?.data?.success_count ?? 0,
        failedCount: res?.failedCount ?? res?.data?.failed_count ?? 0,
        errors: res?.errors ?? res?.data?.errors ?? [],
      };
    }),

  // ─── Konnect v3: OMS reads ────────────────────────────────────────────────

  /**
   * GET /oms/v3/shipment/history
   * Fetches historical orders using low-level Fynd bag statuses (e.g. "bag_invoiced").
   * Returns raw Fynd data — useful for auditing processed orders.
   */
  getShipmentHistory: memberProcedure
    .input(
      z.object({
        dateFrom: z.string().datetime().optional(),
        dateTo: z.string().datetime().optional(),
        orderStatus: z.string().optional(),
        pageNumber: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(50),
        locationCode: z.string().optional(),
      }).optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      // Shipment history is available on the production URL
      const baseUrl = env.FYND_PROD_URL;
      const client = createFyndClient(credentials, baseUrl);

      const data = await client.getShipmentHistory({
        dateFrom: input?.dateFrom,
        dateTo: input?.dateTo,
        orderStatus: input?.orderStatus,
        pageNumber: input?.pageNumber,
        pageSize: input?.pageSize,
        locationCode: input?.locationCode,
      });

      return { data };
    }),

  /**
   * GET /oms/v3/shipment/info?orderId=
   * Returns full shipment detail for a specific order ID.
   */
  getShipmentInfo: memberProcedure
    .input(z.object({ orderId: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const data = await client.getShipmentInfo(input.orderId);
      return { data };
    }),

  // ─── Konnect v3: OMS writes ───────────────────────────────────────────────

  /**
   * POST /oms/v3/shipment/cancel
   * Cancels one or more shipment bags on Fynd.
   */
  cancelOrder: memberProcedure
    .input(
      z.object({
        orderId: z.string().min(1),
        orderItems: z.array(
          z.object({
            orderItemId: z.string().min(1),
            quantity: z.number().int().positive().optional(),
            storeReassignment: z.boolean().default(false),
            reasonCode: z.string().min(1),
          })
        ).min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const body: FyndCancelOrderItem[] = [{
        orderId: input.orderId,
        orderItems: input.orderItems,
      }];

      const res = (await client.cancelShipment(body)) as FyndActionResponse;
      logger.info({ organizationId, orderId: input.orderId }, "Fynd order cancel sent");
      return {
        payloadCount: res?.payloadCount ?? 1,
        successCount: res?.successCount ?? 0,
        failedCount: res?.failedCount ?? 0,
        errors: res?.errors ?? [],
        status: res?.status,
      };
    }),

  /**
   * POST /oms/v3/shipment/confirm
   * Confirms shipment bags on Fynd (moves them to bag_confirmed state).
   */
  confirmOrder: memberProcedure
    .input(
      z.object({
        orderId: z.string().min(1),
        orderItems: z.array(
          z.object({
            orderItemId: z.string().min(1),
            quantity: z.number().int().positive().optional(),
          })
        ).min(1),
        meta: z.object({
          dpName: z.string().optional(),
          awbNumber: z.string().optional(),
          tracking_url: z.string().url().optional(),
          promisedDeliveryDate: z.string().optional(),
          estimatedDeliveryDate: z.string().optional(),
        }).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const body: FyndConfirmOrderItem[] = [{
        orderId: input.orderId,
        orderItems: input.orderItems,
        meta: input.meta,
      }];

      const res = (await client.confirmShipment(body)) as FyndActionResponse;
      logger.info({ organizationId, orderId: input.orderId }, "Fynd order confirm sent");
      return {
        payloadCount: res?.payloadCount ?? 1,
        successCount: res?.successCount ?? 0,
        failedCount: res?.failedCount ?? 0,
        errors: res?.errors ?? [],
        status: res?.status,
      };
    }),

  /**
   * POST /oms/v3/shipment/pack
   * Marks order(s) as packed on Fynd.
   */
  packOrder: memberProcedure
    .input(z.object({ orderIds: z.array(z.string().min(1)).min(1) }))
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const res = (await client.packShipment(input.orderIds)) as FyndActionResponse;
      logger.info({ organizationId, orderIds: input.orderIds }, "Fynd pack sent");
      return {
        payloadCount: res?.payloadCount ?? input.orderIds.length,
        successCount: res?.successCount ?? 0,
        failedCount: res?.failedCount ?? 0,
        errors: res?.errors ?? [],
        status: res?.status,
      };
    }),

  /**
   * POST /oms/v3/shipment/dispatch
   * Dispatches order(s) from the fulfillment center.
   */
  dispatchOrder: memberProcedure
    .input(z.object({ orderIds: z.array(z.string().min(1)).min(1) }))
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const res = (await client.dispatchShipment(input.orderIds)) as FyndActionResponse;
      logger.info({ organizationId, orderIds: input.orderIds }, "Fynd dispatch sent");
      return {
        payloadCount: res?.payloadCount ?? input.orderIds.length,
        successCount: res?.successCount ?? 0,
        failedCount: res?.failedCount ?? 0,
        errors: res?.errors ?? [],
        status: res?.status,
      };
    }),

  /**
   * POST /oms/v3/shipment/invoiceUpdate
   * Attaches a sale or return invoice number and details to an order.
   */
  updateInvoice: memberProcedure
    .input(
      z.object({
        orderId: z.string().min(1),
        invoiceNumber: z.string().min(1),
        invoiceType: z.enum(["sale", "return"]),
        invoiceQrCode: z.string().optional(),
        irnNumber: z.string().optional(),
        signedInvoice: z.string().optional(),
        ackNumber: z.string().optional(),
        ackDate: z.string().optional(),
        orderItems: z.array(
          z.object({
            orderItemId: z.string().min(1),
            quantity: z.union([z.string(), z.number()]).optional(),
            imeiSerialNumber: z.array(z.string()).optional(),
          })
        ).optional(),
        packages: z.array(
          z.object({
            packageId: z.string().min(1),
            packageLengthCm: z.union([z.string(), z.number()]).optional(),
            packageWidthCm: z.union([z.string(), z.number()]).optional(),
            packageHeightCm: z.union([z.string(), z.number()]).optional(),
            packageWeightGms: z.union([z.string(), z.number()]).optional(),
          })
        ).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const body: FyndInvoiceUpdateItem[] = [{
        orderId: input.orderId,
        invoiceNumber: input.invoiceNumber,
        invoiceType: input.invoiceType,
        invoiceQrCode: input.invoiceQrCode,
        irnNumber: input.irnNumber,
        signedInvoice: input.signedInvoice,
        ackNumber: input.ackNumber,
        ackDate: input.ackDate,
        orderItems: input.orderItems,
        packages: input.packages,
      }];

      const res = (await client.updateInvoice(body)) as FyndActionResponse;
      logger.info({ organizationId, orderId: input.orderId }, "Fynd invoice update sent");
      return {
        payloadCount: res?.payloadCount ?? 1,
        successCount: res?.successCount ?? 0,
        failedCount: res?.failedCount ?? 0,
        errors: res?.errors ?? [],
        status: res?.status,
      };
    }),

  /**
   * PUT /oms/v3/shipment/awb
   * Assigns an AWB number and courier for self-ship orders.
   */
  updateAwb: memberProcedure
    .input(
      z.object({
        awbNumber: z.string().min(1),
        courierName: z.string().min(1),
        orderId: z.string().min(1),
        isSelfShip: z.boolean().optional(),
        autoDispatch: z.boolean(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) throw new Error("Organization context required");

      const integration = await db.integration.findFirst({
        where: { organizationId, source: IntegrationSource.FYND_OMS, status: IntegrationStatus.ACTIVE },
      });
      if (!integration) throw new Error("Fynd integration not configured");

      const credentials = FyndKonnectCredentialsSchema.parse(
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
      );
      const client = createFyndClient(credentials, env.FYND_API_URL);

      const body: FyndAwbUpdateItem[] = [{
        awbNumber: input.awbNumber,
        courierName: input.courierName,
        orderId: input.orderId,
        isSelfShip: input.isSelfShip,
        autoDispatch: input.autoDispatch,
      }];

      const res = (await client.updateAwb(body)) as FyndActionResponse;
      logger.info({ organizationId, orderId: input.orderId }, "Fynd AWB update sent");
      return {
        payloadCount: res?.payloadCount ?? res?.data?.payload_count ?? 1,
        successCount: res?.successCount ?? res?.data?.success_count ?? 0,
        failedCount: res?.failedCount ?? res?.data?.failed_count ?? 0,
        errors: res?.errors ?? res?.data?.errors ?? [],
        status: res?.status,
      };
    }),
});
