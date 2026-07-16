import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import { db } from "@/server/db";
import { env } from "@/env.mjs";
import { calculateReorder, logger } from "utils";

const FORECAST_HORIZONS = [7, 30, 60, 90] as const;

async function callMlForecast(
  skuId: string,
  warehouseId: string | null,
  history: Array<{ date: Date; salesQuantity: number }>
) {
  const url = env.ML_SERVICE_URL ?? "http://localhost:8000";
  const apiKey = env.ML_SERVICE_API_KEY;

  const body = {
    skuId,
    warehouseId,
    history: history.map((h) => ({
      date: h.date.toISOString().slice(0, 10),
      salesQuantity: h.salesQuantity,
    })),
    horizons: FORECAST_HORIZONS,
  };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
    headers["X-API-Key"] = apiKey;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/forecast`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`ML service error ${res.status}: ${text}`);
    }

    return (await res.json()) as {
    skuId: string;
    warehouseId: string | null;
    modelType: string;
    modelVersion: string;
    forecasts: Array<{
      horizon: number;
      forecastDate: string;
      predictedDemand: number;
      lowerBound: number;
      upperBound: number;
      confidence: number;
    }>;
    };
  } finally {
    clearTimeout(timeout);
  }
}

export const forecastRouter = router({
  generate: protectedProcedure
    .input(
      z
        .object({
          skuIds: z.array(z.string()).optional(),
          minHistoryDays: z.number().min(1).default(7),
        })
        .optional()
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const mlUrl = env.ML_SERVICE_URL;
      if (!mlUrl) {
        throw new Error("ML_SERVICE_URL not configured");
      }

      const skuFilter = input?.skuIds?.length
        ? { id: { in: input.skuIds } }
        : {};
      const skus = await db.sKU.findMany({
        where: { organizationId, ...skuFilter, isActive: true },
        select: { id: true },
      });

      const minDays = input?.minHistoryDays ?? 7;
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 90);

      let generated = 0;
      let failed = 0;

      for (const sku of skus) {
        try {
          const history = await db.demandHistory.findMany({
            where: {
              organizationId,
              skuId: sku.id,
              date: { gte: cutoff },
              salesQuantity: { gte: 0 },
            },
            orderBy: { date: "asc" },
            select: { date: true, salesQuantity: true, warehouseId: true },
          });

          const AGGREGATE = "__AGGREGATE__";
          const byWarehouse = new Map<string, typeof history>();
          for (const h of history) {
            const wh = h.warehouseId ?? AGGREGATE;
            if (!byWarehouse.has(wh)) {
              byWarehouse.set(wh, []);
            }
            byWarehouse.get(wh)!.push(h);
          }

          for (const [whId, points] of byWarehouse) {
            if (points.length < minDays) continue;

            const total = points.reduce(
              (sum, p) => sum + p.salesQuantity,
              0
            );
            const maxPoint = points.reduce(
              (max, p) => (p.salesQuantity > max ? p.salesQuantity : max),
              0
            );
            const isFlat = maxPoint === 0;

            const response = await callMlForecast(
              sku.id,
              whId === AGGREGATE ? null : whId,
              points
            );

            const warehouseIdForDb = whId === AGGREGATE ? AGGREGATE : whId;

            for (const f of response.forecasts) {
              const isLowConfidence =
                points.length < minDays * 2 || isFlat;

              await db.forecast.upsert({
                where: {
                  skuId_warehouseId_forecastDate_horizon: {
                    skuId: sku.id,
                    warehouseId: warehouseIdForDb,
                    forecastDate: new Date(f.forecastDate),
                    horizon: f.horizon,
                  },
                },
                create: {
                  organizationId,
                  skuId: sku.id,
                  warehouseId: warehouseIdForDb,
                  forecastDate: new Date(f.forecastDate),
                  horizon: f.horizon,
                  predictedDemand: f.predictedDemand,
                  lowerBound: f.lowerBound,
                  upperBound: f.upperBound,
                  confidence: f.confidence,
                  modelType: response.modelType,
                  modelVersion: response.modelVersion,
                  features: {
                    historyPoints: points.length,
                    totalHistoryDemand: total,
                    lowConfidence: isLowConfidence,
                  },
                },
                update: {
                  predictedDemand: f.predictedDemand,
                  lowerBound: f.lowerBound,
                  upperBound: f.upperBound,
                  confidence: f.confidence,
                  modelType: response.modelType,
                  modelVersion: response.modelVersion,
                  features: {
                    historyPoints: points.length,
                    totalHistoryDemand: total,
                    lowConfidence: isLowConfidence,
                  },
                },
              });
              generated++;
            }
          }
        } catch (err) {
          failed++;
          logger.error({ err, skuId: sku.id }, "Forecast failed for SKU");
        }
      }

      return { generated, failed, skusProcessed: skus.length };
    }),

  list: protectedProcedure
    .input(
      z
        .object({
          skuId: z.string().optional(),
          warehouseId: z.string().optional(),
          horizon: z.number().optional(),
          limit: z.number().min(1).max(100).default(50),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const items = await db.forecast.findMany({
        where: {
          organizationId,
          ...(input?.skuId && { skuId: input.skuId }),
          ...(input?.warehouseId && { warehouseId: input.warehouseId }),
          ...(input?.horizon && { horizon: input.horizon }),
        },
        take: input?.limit ?? 50,
        orderBy: [{ forecastDate: "asc" }, { skuId: "asc" }],
        include: {
          sku: {
            select: { id: true, internalSKU: true, name: true, abcClass: true },
          },
        },
      });

      return { items };
    }),

  reorderRecommendations: protectedProcedure
    .input(
      z
        .object({
          urgency: z.enum(["critical", "high", "medium", "low"]).optional(),
          limit: z.number().min(1).max(100).default(50),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const inventory = await db.inventory.findMany({
        where: {
          sku: { organizationId, isActive: true },
          warehouse: { organizationId, isActive: true },
        },
        include: {
          sku: {
            select: {
              id: true,
              internalSKU: true,
              name: true,
              abcClass: true,
              leadTimeDays: true,
              safetyStockDays: true,
              targetDOH: true,
              moq: true,
              costPrice: true,
              sellingPrice: true,
            },
          },
          warehouse: {
            select: { id: true, code: true, name: true },
          },
        },
      });

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const recommendations: Array<{
        inventoryId: string;
        skuId: string;
        sku: { internalSKU: string; name: string; abcClass: string };
        warehouse: { id: string; code: string; name: string };
        quantityAvailable: number;
        reorderPoint: number;
        targetStock: number;
        recommendedQty: number;
        urgency: string;
        daysUntilStockout: number;
        estimatedCost: number;
        lowConfidence: boolean;
        forecastConfidence?: number;
      }> = [];

      for (const inv of inventory) {
        const forecast7 = await db.forecast.findFirst({
          where: {
            skuId: inv.skuId,
            warehouseId: inv.warehouseId,
            horizon: 7,
            forecastDate: { gte: today },
          },
          orderBy: { forecastDate: "asc" },
        });

        const dailyDemand = forecast7
          ? forecast7.predictedDemand / 7
          : 0;

        const lowConfidence =
          !forecast7 ||
          Boolean(
            (forecast7.features as { lowConfidence?: boolean } | null)
              ?.lowConfidence
          );

        const result = calculateReorder({
          quantityAvailable: inv.quantityAvailable,
          dailyDemand,
          leadTimeDays: inv.sku.leadTimeDays,
          safetyStockDays: inv.sku.safetyStockDays,
          targetDOH: inv.sku.targetDOH,
          moq: inv.sku.moq,
        });

        if (!result.shouldReorder) continue;

        if (input?.urgency && result.urgency !== input.urgency) continue;

        const estimatedCost =
          result.recommendedQty * Number(inv.sku.costPrice);

        recommendations.push({
          inventoryId: inv.id,
          skuId: inv.skuId,
          sku: {
            internalSKU: inv.sku.internalSKU,
            name: inv.sku.name,
            abcClass: inv.sku.abcClass,
          },
          warehouse: inv.warehouse,
          quantityAvailable: inv.quantityAvailable,
          reorderPoint: result.reorderPoint,
          targetStock: result.targetStock,
          recommendedQty: result.recommendedQty,
          urgency: result.urgency,
          daysUntilStockout: result.daysUntilStockout,
          estimatedCost,
          lowConfidence,
          forecastConfidence: forecast7?.confidence,
        });
      }

      recommendations.sort((a, b) => {
        const order = { critical: 0, high: 1, medium: 2, low: 3 };
        return (order[a.urgency as keyof typeof order] ?? 4) - (order[b.urgency as keyof typeof order] ?? 4);
      });

      const limited = recommendations.slice(0, input?.limit ?? 50);

      return { items: limited, total: recommendations.length };
    }),
});
