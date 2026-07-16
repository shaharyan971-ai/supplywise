import { describe, it, expect } from "vitest";
import { calculateReorder } from "./reorder";

describe("calculateReorder", () => {
  it("recommends reorder when stock below reorder point", () => {
    const result = calculateReorder({
      quantityAvailable: 5,
      dailyDemand: 2,
      leadTimeDays: 7,
      safetyStockDays: 3,
      targetDOH: 30,
      moq: 10,
    });
    expect(result.shouldReorder).toBe(true);
    expect(result.reorderPoint).toBe(20);
    expect(result.targetStock).toBe(60);
    expect(result.recommendedQty).toBe(55);
    expect(["critical", "high"]).toContain(result.urgency);
  });

  it("does not recommend when stock above reorder point", () => {
    const result = calculateReorder({
      quantityAvailable: 50,
      dailyDemand: 2,
      leadTimeDays: 7,
      safetyStockDays: 3,
      targetDOH: 30,
      moq: 10,
    });
    expect(result.shouldReorder).toBe(false);
    expect(result.recommendedQty).toBe(0);
  });

  it("respects MOQ for recommended quantity", () => {
    const result = calculateReorder({
      quantityAvailable: 5,
      dailyDemand: 1,
      leadTimeDays: 5,
      safetyStockDays: 5,
      targetDOH: 14,
      moq: 25,
    });
    expect(result.shouldReorder).toBe(true);
    expect(result.recommendedQty).toBe(25);
  });

  it("returns high urgency when days until stockout <= lead time", () => {
    const result = calculateReorder({
      quantityAvailable: 10,
      dailyDemand: 2,
      leadTimeDays: 7,
      safetyStockDays: 3,
      targetDOH: 30,
      moq: 10,
    });
    expect(result.daysUntilStockout).toBe(5);
    expect(result.urgency).toBe("high");
  });

  it("returns critical when stock is zero", () => {
    const result = calculateReorder({
      quantityAvailable: 0,
      dailyDemand: 2,
      leadTimeDays: 7,
      safetyStockDays: 3,
      targetDOH: 30,
      moq: 10,
    });
    expect(result.urgency).toBe("critical");
    expect(result.recommendedQty).toBeGreaterThanOrEqual(10);
  });
});
