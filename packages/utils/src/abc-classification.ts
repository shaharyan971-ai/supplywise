/** ABC thresholds: A=top 50%, B=next 30%, C=bottom 20% */
const ABC_THRESHOLDS = {
  A: 0.5,
  B: 0.3,
  C: 0.2,
} as const;

export type ABCClass = "A" | "B" | "C";

export interface SkuRevenue {
  skuId: string;
  revenue: number;
}

/**
 * Classifies SKUs into A/B/C based on revenue (descending).
 * A = top 50% of cumulative revenue
 * B = next 30%
 * C = bottom 20%
 */
export function classifyABC(skuRevenues: SkuRevenue[]): Map<string, ABCClass> {
  const sorted = [...skuRevenues].sort((a, b) => b.revenue - a.revenue);
  const totalRevenue = sorted.reduce((sum, s) => sum + s.revenue, 0);

  if (totalRevenue === 0) {
    return new Map(sorted.map((s) => [s.skuId, "C"]));
  }

  const result = new Map<string, ABCClass>();
  let cumulative = 0;

  for (const sku of sorted) {
    const pctBefore = cumulative / totalRevenue;
    cumulative += sku.revenue;
    const pctAfter = cumulative / totalRevenue;

    if (pctBefore < ABC_THRESHOLDS.A) {
      result.set(sku.skuId, "A");
    } else if (pctBefore < ABC_THRESHOLDS.A + ABC_THRESHOLDS.B) {
      result.set(sku.skuId, "B");
    } else {
      result.set(sku.skuId, "C");
    }
  }

  return result;
}
