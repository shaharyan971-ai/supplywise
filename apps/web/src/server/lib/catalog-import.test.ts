import { describe, it, expect } from "vitest";
import {
  parseCsvToRows,
  validateRow,
  validateAllRows,
  mapToSkuCreateData,
  mapToSkuUpdateData,
  type ImportedSkuRow,
} from "./catalog-import";

const MINIMAL_CSV = `internalSKU,name,costPrice,sellingPrice,leadTimeDays
SKU-001,Widget A,10.50,19.99,14`;

const CSV_WITH_VENDOR = `internalSKU,name,costPrice,sellingPrice,leadTimeDays,vendorName,vendorContactEmail,vendorLeadTimeDays,vendorMinOrderQty
SKU-002,Gadget B,5,12,7,Acme Corp,vendor@acme.com,10,50`;

const CSV_WITH_OPTIONAL = `internalSKU,name,costPrice,sellingPrice,leadTimeDays,category,brand,moq,safetyStockDays,targetDOH,sourceMapping
SKU-003,Thing C,1.00,2.50,3,Electronics,BrandX,10,14,45,"{""fynd"":""F123"",""amazonSeller"":""ASIN1""}"`;

const INVALID_CSV_MISSING_HEADER = `internalSKU,name,costPrice
SKU-001,Widget,10,20,14`;

const INVALID_ROW_BAD_NUMBERS = `internalSKU,name,costPrice,sellingPrice,leadTimeDays
SKU-001,Widget,not-a-number,19.99,14`;

describe("catalog-import", () => {
  describe("parseCsvToRows", () => {
    it("parses minimal valid CSV", () => {
      const { rows, errors } = parseCsvToRows(MINIMAL_CSV);
      expect(errors).toHaveLength(0);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        internalSKU: "SKU-001",
        name: "Widget A",
        costPrice: "10.50",
        sellingPrice: "19.99",
        leadTimeDays: "14",
      });
    });

    it("parses CSV with vendor columns", () => {
      const { rows, errors } = parseCsvToRows(CSV_WITH_VENDOR);
      expect(errors).toHaveLength(0);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        internalSKU: "SKU-002",
        name: "Gadget B",
        vendorName: "Acme Corp",
        vendorContactEmail: "vendor@acme.com",
        vendorLeadTimeDays: "10",
        vendorMinOrderQty: "50",
      });
    });

    it("parses CSV with optional and sourceMapping", () => {
      const { rows, errors } = parseCsvToRows(CSV_WITH_OPTIONAL);
      expect(errors).toHaveLength(0);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        internalSKU: "SKU-003",
        category: "Electronics",
        brand: "BrandX",
        moq: "10",
        safetyStockDays: "14",
        targetDOH: "45",
      });
      expect(rows[0]?.sourceMapping).toContain('"fynd":"F123"');
    });

    it("returns error when required column is missing", () => {
      const { rows, errors } = parseCsvToRows(INVALID_CSV_MISSING_HEADER);
      expect(rows).toHaveLength(0);
      expect(errors.some((e) => e.message.includes("Missing required"))).toBe(true);
    });

    it("normalizes header case", () => {
      const csv = "InternalSku,Name,CostPrice,SellingPrice,LeadTimeDays\nX,Y,1,2,3";
      const { rows, errors } = parseCsvToRows(csv);
      expect(errors).toHaveLength(0);
      expect(rows[0]).toMatchObject({
        internalSKU: "X",
        name: "Y",
        costPrice: "1",
        sellingPrice: "2",
        leadTimeDays: "3",
      });
    });
  });

  describe("validateRow", () => {
    it("returns no errors for valid row", () => {
      const row: ImportedSkuRow = {
        internalSKU: "SKU-1",
        name: "Product",
        costPrice: "10",
        sellingPrice: "20",
        leadTimeDays: "7",
      };
      expect(validateRow(row, 0)).toHaveLength(0);
    });

    it("returns error for missing internalSKU", () => {
      const row: ImportedSkuRow = {
        internalSKU: "",
        name: "Product",
        costPrice: "10",
        sellingPrice: "20",
        leadTimeDays: "7",
      };
      const errs = validateRow(row, 0);
      expect(errs.some((e) => e.field === "internalSKU")).toBe(true);
    });

    it("returns error for invalid costPrice", () => {
      const row: ImportedSkuRow = {
        internalSKU: "SKU-1",
        name: "Product",
        costPrice: "abc",
        sellingPrice: "20",
        leadTimeDays: "7",
      };
      const errs = validateRow(row, 0);
      expect(errs.some((e) => e.field === "costPrice")).toBe(true);
    });

    it("returns error for invalid sourceMapping JSON", () => {
      const row: ImportedSkuRow = {
        internalSKU: "SKU-1",
        name: "Product",
        costPrice: "10",
        sellingPrice: "20",
        leadTimeDays: "7",
        sourceMapping: "not valid json",
      };
      const errs = validateRow(row, 0);
      expect(errs.some((e) => e.field === "sourceMapping")).toBe(true);
    });
  });

  describe("validateAllRows", () => {
    it("splits valid and invalid rows", () => {
      const { rows } = parseCsvToRows(INVALID_ROW_BAD_NUMBERS);
      const { validRows, errors } = validateAllRows(rows);
      expect(validRows).toHaveLength(0);
      expect(errors.length).toBeGreaterThan(0);
    });

    it("produces validated rows with numeric fields", () => {
      const { rows } = parseCsvToRows(MINIMAL_CSV);
      const { validRows, errors } = validateAllRows(rows);
      expect(errors).toHaveLength(0);
      expect(validRows).toHaveLength(1);
      expect(validRows[0]).toMatchObject({
        costPriceNum: 10.5,
        sellingPriceNum: 19.99,
        leadTimeDaysNum: 14,
        moqNum: 1,
        safetyStockDaysNum: 7,
        targetDOHNum: 30,
      });
    });

    it("uses vendor overrides when present", () => {
      const { rows } = parseCsvToRows(CSV_WITH_VENDOR);
      const { validRows } = validateAllRows(rows);
      expect(validRows[0]).toMatchObject({
        leadTimeDaysNum: 7,
        vendorLeadTimeDaysNum: 10,
        vendorMinOrderQtyNum: 50,
      });
    });
  });

  describe("mapToSkuCreateData", () => {
    it("maps validated row to Prisma create shape", () => {
      const { rows } = parseCsvToRows(MINIMAL_CSV);
      const { validRows } = validateAllRows(rows);
      const data = mapToSkuCreateData("org-1", validRows[0]!);
      expect(data).toMatchObject({
        internalSKU: "SKU-001",
        name: "Widget A",
        costPrice: 10.5,
        sellingPrice: 19.99,
        leadTimeDays: 14,
        moq: 1,
        safetyStockDays: 7,
        targetDOH: 30,
      });
      expect(data.organization).toEqual({ connect: { id: "org-1" } });
    });

    it("uses vendor lead time and MOQ when provided", () => {
      const { rows } = parseCsvToRows(CSV_WITH_VENDOR);
      const { validRows } = validateAllRows(rows);
      const data = mapToSkuCreateData("org-1", validRows[0]!);
      expect(data.leadTimeDays).toBe(10);
      expect(data.moq).toBe(50);
    });
  });

  describe("mapToSkuUpdateData", () => {
    it("maps to update shape without organization", () => {
      const { rows } = parseCsvToRows(MINIMAL_CSV);
      const { validRows } = validateAllRows(rows);
      const data = mapToSkuUpdateData(validRows[0]!);
      expect(data).toMatchObject({
        name: "Widget A",
        costPrice: 10.5,
        sellingPrice: 19.99,
        leadTimeDays: 14,
      });
      expect(data).not.toHaveProperty("organization");
    });
  });
});
