import { describe, it, expect, vi, beforeEach } from "vitest";
import { appRouter } from "@/server/api/root";
import { createCallerFactory } from "@/server/api/trpc";

const mockSkuFindMany = vi.fn();
const mockSkuFindFirst = vi.fn();
const mockSkuCreate = vi.fn();
const mockSkuUpdate = vi.fn();
const mockVendorFindFirst = vi.fn();
const mockVendorCreate = vi.fn();

vi.mock("@/server/db", () => ({
  db: {
    sKU: {
      findMany: (...args: unknown[]) => mockSkuFindMany(...args),
      findFirst: (...args: unknown[]) => mockSkuFindFirst(...args),
      create: (...args: unknown[]) => mockSkuCreate(...args),
      update: (...args: unknown[]) => mockSkuUpdate(...args),
    },
    vendor: {
      findFirst: (...args: unknown[]) => mockVendorFindFirst(...args),
      create: (...args: unknown[]) => mockVendorCreate(...args),
    },
  },
}));

const createCaller = createCallerFactory(appRouter);

const CSV_CREATE_ONLY = `internalSKU,name,costPrice,sellingPrice,leadTimeDays
IMPORT-1,Import Product 1,10,20,7`;

const CSV_WITH_VENDOR = `internalSKU,name,costPrice,sellingPrice,leadTimeDays,vendorName,vendorContactEmail
IMPORT-2,Vendor Product,5,15,14,Vendor Co,vendor@co.com`;

describe("skuImport router integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSkuFindMany.mockResolvedValue([]);
    mockSkuFindFirst.mockResolvedValue(null);
    mockSkuCreate.mockResolvedValue({ id: "new-sku-1", internalSKU: "IMPORT-1" });
    mockSkuUpdate.mockResolvedValue({ id: "existing-1" });
    mockVendorFindFirst.mockResolvedValue(null);
    mockVendorCreate.mockResolvedValue({ id: "vendor-1", name: "Vendor Co" });
  });

  describe("parsePreview", () => {
    it("returns preview with new/existing counts for create-only mode", async () => {
      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      const result = await caller.skuImport.parsePreview({
        csvText: CSV_CREATE_ONLY,
        conflictMode: "create-only",
      });

      expect(result.stats.totalRows).toBe(1);
      expect(result.stats.newCount).toBe(1);
      expect(result.stats.existingCount).toBe(0);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]).toMatchObject({
        internalSKU: "IMPORT-1",
        name: "Import Product 1",
        status: "new",
      });
    });

    it("returns existing status when SKU exists for upsert mode", async () => {
      mockSkuFindMany.mockResolvedValue([{ internalSKU: "IMPORT-1" }]);

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      const result = await caller.skuImport.parsePreview({
        csvText: CSV_CREATE_ONLY,
        conflictMode: "upsert",
      });

      expect(result.stats.existingCount).toBe(1);
      expect(result.stats.newCount).toBe(0);
      expect(result.rows[0]?.status).toBe("existing");
    });

    it("validates and reports invalid rows", async () => {
      const invalidCsv = `internalSKU,name,costPrice,sellingPrice,leadTimeDays
,Missing SKU,10,20,7`;

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      const result = await caller.skuImport.parsePreview({
        csvText: invalidCsv,
        conflictMode: "create-only",
      });

      expect(result.stats.invalidCount).toBe(1);
      expect(result.errors.some((e) => e.message.includes("internalSKU"))).toBe(true);
    });
  });

  describe("runImport", () => {
    it("create-only: creates new SKU and skips existing", async () => {
      mockSkuFindFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "existing-id" });

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      const twoRows = `${CSV_CREATE_ONLY}\nIMPORT-2,Second Product,1,2,3`;
      const result = await caller.skuImport.runImport({
        csvText: twoRows,
        conflictMode: "create-only",
      });

      expect(result.createdCount).toBe(1);
      expect(result.skippedCount).toBe(1);
      expect(mockSkuCreate).toHaveBeenCalledTimes(1);
      expect(mockSkuUpdate).not.toHaveBeenCalled();
    });

    it("update-only: updates existing and skips new", async () => {
      mockSkuFindFirst
        .mockResolvedValueOnce({ id: "existing-1" })
        .mockResolvedValueOnce(null);

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      const twoRows = `${CSV_CREATE_ONLY}\nIMPORT-2,Second Product,1,2,3`;
      const result = await caller.skuImport.runImport({
        csvText: twoRows,
        conflictMode: "update-only",
      });

      expect(result.updatedCount).toBe(1);
      expect(result.skippedCount).toBe(1);
      expect(mockSkuUpdate).toHaveBeenCalledTimes(1);
      expect(mockSkuCreate).not.toHaveBeenCalled();
    });

    it("upsert: creates new and updates existing", async () => {
      mockSkuFindFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "existing-2" });

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      const twoRows = `${CSV_CREATE_ONLY}\nIMPORT-2,Second Product,1,2,3`;
      const result = await caller.skuImport.runImport({
        csvText: twoRows,
        conflictMode: "upsert",
      });

      expect(result.createdCount).toBe(1);
      expect(result.updatedCount).toBe(1);
      expect(result.skippedCount).toBe(0);
      expect(mockSkuCreate).toHaveBeenCalledTimes(1);
      expect(mockSkuUpdate).toHaveBeenCalledTimes(1);
    });

    it("creates vendor when vendorName present", async () => {
      mockSkuFindFirst.mockResolvedValue(null);

      const caller = createCaller({
        db: await import("@/server/db").then((m) => m.db),
        userId: "user-1",
        orgId: "org-1",
        organizationId: "org-1",
        userRole: "OWNER",
      });

      await caller.skuImport.runImport({
        csvText: CSV_WITH_VENDOR,
        conflictMode: "create-only",
      });

      expect(mockVendorFindFirst).toHaveBeenCalled();
      expect(mockVendorCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: "Vendor Co",
            contactEmail: "vendor@co.com",
          }),
        })
      );
    });
  });
});
