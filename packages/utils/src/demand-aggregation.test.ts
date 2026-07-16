import { describe, it, expect } from "vitest";

/** Pure logic: aggregate order items into demand by (skuId, warehouseId, date) */
function aggregateDemand(
  orders: Array<{
    orderStatus: "DELIVERED" | "RETURNED";
    orderDate: Date;
    warehouseId: string | null;
    items: Array<{ skuId: string; quantity: number }>;
  }>
): Map<string, { sales: number; returns: number }> {
  const AGGREGATE_WAREHOUSE = "__AGGREGATE__";
  const aggregated = new Map<string, { sales: number; returns: number }>();

  for (const order of orders) {
    const dateKey = order.orderDate.toISOString().slice(0, 10);
    const warehouseId = order.warehouseId ?? AGGREGATE_WAREHOUSE;

    for (const item of order.items) {
      const key = `${item.skuId}|${warehouseId}|${dateKey}`;
      const current = aggregated.get(key) ?? { sales: 0, returns: 0 };

      if (order.orderStatus === "DELIVERED") {
        current.sales += item.quantity;
      } else if (order.orderStatus === "RETURNED") {
        current.returns += item.quantity;
      }
      aggregated.set(key, current);
    }
  }
  return aggregated;
}

describe("demand aggregation", () => {
  it("aggregates sales from DELIVERED orders", () => {
    const orders = [
      {
        orderStatus: "DELIVERED" as const,
        orderDate: new Date("2024-01-15"),
        warehouseId: "WH1",
        items: [{ skuId: "SKU-A", quantity: 5 }],
      },
    ];
    const result = aggregateDemand(orders);
    expect(result.get("SKU-A|WH1|2024-01-15")).toEqual({ sales: 5, returns: 0 });
  });

  it("aggregates returns from RETURNED orders", () => {
    const orders = [
      {
        orderStatus: "RETURNED" as const,
        orderDate: new Date("2024-01-15"),
        warehouseId: null,
        items: [{ skuId: "SKU-B", quantity: 2 }],
      },
    ];
    const result = aggregateDemand(orders);
    expect(result.get("SKU-B|__AGGREGATE__|2024-01-15")).toEqual({
      sales: 0,
      returns: 2,
    });
  });

  it("sums multiple orders for same sku/warehouse/date", () => {
    const orders = [
      {
        orderStatus: "DELIVERED" as const,
        orderDate: new Date("2024-01-15"),
        warehouseId: "WH1",
        items: [{ skuId: "SKU-A", quantity: 3 }],
      },
      {
        orderStatus: "DELIVERED" as const,
        orderDate: new Date("2024-01-15"),
        warehouseId: "WH1",
        items: [{ skuId: "SKU-A", quantity: 7 }],
      },
    ];
    const result = aggregateDemand(orders);
    expect(result.get("SKU-A|WH1|2024-01-15")).toEqual({ sales: 10, returns: 0 });
  });

  it("uses AGGREGATE for null warehouseId", () => {
    const orders = [
      {
        orderStatus: "DELIVERED" as const,
        orderDate: new Date("2024-01-15"),
        warehouseId: null,
        items: [{ skuId: "SKU-C", quantity: 1 }],
      },
    ];
    const result = aggregateDemand(orders);
    expect(result.get("SKU-C|__AGGREGATE__|2024-01-15")).toEqual({
      sales: 1,
      returns: 0,
    });
  });
});
