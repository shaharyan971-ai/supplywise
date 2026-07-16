import { describe, it, expect } from "vitest";
import { classifyABC } from "./abc-classification";

describe("classifyABC", () => {
  it("assigns A to top 50%, B to next 30%, C to bottom 20%", () => {
    const skus = [
      { skuId: "1", revenue: 100 },
      { skuId: "2", revenue: 60 },
      { skuId: "3", revenue: 30 },
      { skuId: "4", revenue: 10 },
    ];
    const result = classifyABC(skus);
    expect(result.get("1")).toBe("A");
    expect(result.get("2")).toBe("B");
    expect(result.get("3")).toBe("C");
    expect(result.get("4")).toBe("C");
  });

  it("assigns C to all when total revenue is 0", () => {
    const skus = [
      { skuId: "1", revenue: 0 },
      { skuId: "2", revenue: 0 },
    ];
    const result = classifyABC(skus);
    expect(result.get("1")).toBe("C");
    expect(result.get("2")).toBe("C");
  });

  it("handles single SKU", () => {
    const skus = [{ skuId: "1", revenue: 1000 }];
    const result = classifyABC(skus);
    expect(result.get("1")).toBe("A");
  });

  it("sorts by revenue descending before classifying", () => {
    const skus = [
      { skuId: "low", revenue: 10 },
      { skuId: "high", revenue: 90 },
    ];
    const result = classifyABC(skus);
    expect(result.get("high")).toBe("A");
    expect(result.get("low")).toBe("C");
  });
});
