/**
 * Reorder recommendation logic.
 * reorderPoint = dailyDemand * (leadTimeDays + safetyStockDays)
 * recommendedQty = max(moq, targetStock - quantityAvailable)
 */

export type ReorderUrgency = "critical" | "high" | "medium" | "low";

export interface ReorderParams {
  quantityAvailable: number;
  dailyDemand: number;
  leadTimeDays: number;
  safetyStockDays: number;
  targetDOH: number;
  moq: number;
}

export interface ReorderResult {
  reorderPoint: number;
  targetStock: number;
  recommendedQty: number;
  urgency: ReorderUrgency;
  daysUntilStockout: number;
  shouldReorder: boolean;
}

export function calculateReorder(params: ReorderParams): ReorderResult {
  const {
    quantityAvailable,
    dailyDemand,
    leadTimeDays,
    safetyStockDays,
    targetDOH,
    moq,
  } = params;

  const reorderPoint = Math.ceil(
    dailyDemand * (leadTimeDays + safetyStockDays)
  );
  const targetStock = Math.ceil(dailyDemand * targetDOH);
  const daysUntilStockout =
    dailyDemand > 0 ? quantityAvailable / dailyDemand : Infinity;

  let shouldReorder = false;
  let recommendedQty = 0;

  if (quantityAvailable <= reorderPoint) {
    shouldReorder = true;
    recommendedQty = Math.max(
      moq,
      Math.ceil(targetStock - quantityAvailable)
    );
  }

  let urgency: ReorderUrgency = "low";
  if (quantityAvailable <= 0 || daysUntilStockout <= 0) {
    urgency = "critical";
  } else if (daysUntilStockout <= leadTimeDays) {
    urgency = "high";
  } else if (daysUntilStockout <= leadTimeDays + safetyStockDays) {
    urgency = "medium";
  } else if (shouldReorder) {
    urgency = "low";
  }

  return {
    reorderPoint,
    targetStock,
    recommendedQty,
    urgency,
    daysUntilStockout: Math.round(daysUntilStockout * 10) / 10,
    shouldReorder,
  };
}
