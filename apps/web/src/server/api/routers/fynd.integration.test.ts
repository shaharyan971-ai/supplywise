import { describe, it, expect, vi, beforeEach } from "vitest";
import { appRouter } from "@/server/api/root";
import { createCallerFactory } from "@/server/api/trpc";
import { IntegrationSource, IntegrationStatus, UserRole } from "@prisma/client";

// Mock DB methods
const mockIntegrationFindFirst = vi.fn();
const mockIntegrationUpdate = vi.fn();
const mockSyncLogCreate = vi.fn();
const mockSyncLogUpdate = vi.fn();
const mockOrderUpsert = vi.fn();
const mockOrderItemFindFirst = vi.fn();
const mockOrderItemCreate = vi.fn();
const mockOrderItemUpdate = vi.fn();
const mockOrderItemDeleteMany = vi.fn();
const mockSkuFindFirst = vi.fn();
const mockSkuFindMany = vi.fn();
const mockWarehouseUpsert = vi.fn();
const mockInventoryUpsert = vi.fn();

vi.mock("@/server/db", () => ({
  db: {
    integration: {
      findFirst: (...args: unknown[]) => mockIntegrationFindFirst(...args),
      update: (...args: unknown[]) => mockIntegrationUpdate(...args),
    },
    syncLog: {
      create: (...args: unknown[]) => mockSyncLogCreate(...args),
      update: (...args: unknown[]) => mockSyncLogUpdate(...args),
    },
    order: {
      upsert: (...args: unknown[]) => mockOrderUpsert(...args),
    },
    orderItem: {
      findFirst: (...args: unknown[]) => mockOrderItemFindFirst(...args),
      create: (...args: unknown[]) => mockOrderItemCreate(...args),
      update: (...args: unknown[]) => mockOrderItemUpdate(...args),
      deleteMany: (...args: unknown[]) => mockOrderItemDeleteMany(...args),
    },
    sKU: {
      findFirst: (...args: unknown[]) => mockSkuFindFirst(...args),
      findMany: (...args: unknown[]) => mockSkuFindMany(...args),
    },
    warehouse: {
      upsert: (...args: unknown[]) => mockWarehouseUpsert(...args),
    },
    inventory: {
      upsert: (...args: unknown[]) => mockInventoryUpsert(...args),
    },
  },
}));

// Mock decryptCredentials to return plain mock credentials
vi.mock("utils", () => ({
  encryptCredentials: () => "encrypted",
  decryptCredentials: () => ({ mode: "location" as const, username: "testuser", password: "testpassword" }),
  logger: {
    info: () => {},
    error: () => {},
  },
}));

// Mock Fynd Client request methods
const mockGetShipments = vi.fn();
const mockGetListings = vi.fn();

vi.mock("integrations", () => {
  return {
    getKonnectAccessToken: vi.fn().mockResolvedValue({ accessToken: "mock-token", expiresAt: 9999999999 }),
    FyndClient: vi.fn().mockImplementation(() => {
      return {
        getShipments: (...args: unknown[]) => mockGetShipments(...args),
        getListings: (...args: unknown[]) => mockGetListings(...args),
      };
    }),
  };
});

const createCaller = createCallerFactory(appRouter);

describe("Fynd integration sync router tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default integrations in DB setup
    mockIntegrationFindFirst.mockResolvedValue({
      id: "int-123",
      organizationId: "org-1",
      source: IntegrationSource.FYND_OMS,
      status: IntegrationStatus.ACTIVE,
      credentials: "encrypted",
    });

    mockSyncLogCreate.mockResolvedValue({ id: "log-1" });
    mockSyncLogUpdate.mockResolvedValue({});
    mockSkuFindFirst.mockResolvedValue({ id: "sku-1", internalSKU: "TEST-SKU" });
    mockSkuFindMany.mockResolvedValue([{ id: "sku-1", internalSKU: "TEST-SKU", sourceMapping: { fynd: "TEST-SKU" } }]);
  });

  describe("syncOrders", () => {
    it("successfully maps and upserts order with line items, then reconciles cancelled items", async () => {
      // Mock Fynd API shipments payload
      mockGetShipments.mockResolvedValue([
        {
          id: "SHIP-001",
          marketplaceOrderId: "ORD-99",
          orderDate: "2026-06-20T12:00:00Z",
          orderingChannel: "STORE",
          orderPrice: {
            orderTotalAmount: 500,
          },
          orderStatus: "confirmed",
          paymentType: "prepaid",
          orderItems: [
            {
              sku: "TEST-SKU",
              quantity: 2,
              orderItemPrice: {
                totalItemPrice: 250,
              },
            },
          ],
        },
      ]);

      mockOrderUpsert.mockResolvedValue({ id: "order-123" });
      mockOrderItemFindFirst.mockResolvedValue(null);
      mockOrderItemCreate.mockResolvedValue({});

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: UserRole.OWNER,
      });

      const res = await caller.integration.fynd.syncOrders({});

      expect(res.processed).toBe(1);
      expect(res.failed).toBe(0);

      // Verify parent order upserted with correct schema fields
      expect(mockOrderUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId_source_externalOrderId: {
              organizationId: "org-1",
              source: IntegrationSource.FYND_OMS,
              externalOrderId: "SHIP-001",
            },
          }),
          create: expect.objectContaining({
            orderNumber: "ORD-99",
            orderStatus: "CONFIRMED", // mapped via mapFyndStatus
            totalAmount: 500,
          }),
        })
      );

      // Verify line item created
      expect(mockOrderItemCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orderId: "order-123",
            skuId: "sku-1",
            quantity: 2,
            unitPrice: 250,
          }),
        })
      );

      // Verify pruning/reconciliation took place
      expect(mockOrderItemDeleteMany).toHaveBeenCalledWith({
        where: {
          orderId: "order-123",
          skuId: {
            notIn: ["sku-1"],
          },
        },
      });
    });

    it("deletes all local order items if the incoming shipment payload has zero items", async () => {
      // Mock Fynd API shipments payload with empty items list
      mockGetShipments.mockResolvedValue([
        {
          id: "SHIP-002",
          marketplaceOrderId: "ORD-100",
          orderDate: "2026-06-20T12:00:00Z",
          orderingChannel: "STORE",
          orderPrice: {
            orderTotalAmount: 0,
          },
          orderStatus: "cancelled",
          paymentType: "prepaid",
          orderItems: [], // No items
        },
      ]);

      mockOrderUpsert.mockResolvedValue({ id: "order-456" });

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: UserRole.OWNER,
      });

      const res = await caller.integration.fynd.syncOrders({});

      expect(res.processed).toBe(1);
      expect(res.failed).toBe(0);

      // Verify pruning/reconciliation deleted ALL items for this order
      expect(mockOrderItemDeleteMany).toHaveBeenCalledWith({
        where: {
          orderId: "order-456",
        },
      });
    });
  });

  describe("syncInventory", () => {
    it("maps and upserts listing inventory levels to mapped warehouse location", async () => {
      // Mock listings inventory payload
      mockGetListings.mockResolvedValue({
        data: [
          {
            sku: "TEST-SKU",
            location_id: "WH-MUM",
            quantity: 100,
          },
        ],
      });

      mockWarehouseUpsert.mockResolvedValue({ id: "warehouse-1", code: "WH-MUM" });
      mockInventoryUpsert.mockResolvedValue({});

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: UserRole.OWNER,
      });

      const res = await caller.integration.fynd.syncInventory({});

      expect(res.processed).toBe(1);
      expect(res.failed).toBe(0);

      // Verify warehouse upserted
      expect(mockWarehouseUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            organizationId_code: {
              organizationId: "org-1",
              code: "WH-MUM",
            },
          },
        })
      );

      // Verify inventory upserted
      expect(mockInventoryUpsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            skuId_warehouseId: {
              skuId: "sku-1",
              warehouseId: "warehouse-1",
            },
          },
          create: expect.objectContaining({
            quantityOnHand: 100,
            quantityAvailable: 100,
          }),
        })
      );
    });
  });
});
