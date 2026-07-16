import { parse } from "csv-parse/sync";
import type { Prisma } from "@prisma/client";

// -----------------------------------------------------------------------------
// CSV column mapping: normalized header (lowercase, trimmed) -> canonical key
// -----------------------------------------------------------------------------

const CSV_HEADER_MAP: Record<string, string> = {
  internalsku: "internalSKU",
  name: "name",
  costprice: "costPrice",
  sellingprice: "sellingPrice",
  leadtimedays: "leadTimeDays",
  category: "category",
  brand: "brand",
  moq: "moq",
  safetystockdays: "safetyStockDays",
  targetdoh: "targetDOH",
  sourcemapping: "sourceMapping",
  vendorname: "vendorName",
  vendorcode: "vendorCode",
  vendorcontactemail: "vendorContactEmail",
  vendorcontactphone: "vendorContactPhone",
  vendorleadtimedays: "vendorLeadTimeDays",
  vendorminorderqty: "vendorMinOrderQty",
};

// -----------------------------------------------------------------------------
// ImportedSkuRow: one parsed CSV row with canonical keys (string values)
// -----------------------------------------------------------------------------

export interface ImportedSkuRow {
  internalSKU: string;
  name: string;
  costPrice: string;
  sellingPrice: string;
  leadTimeDays: string;
  category?: string;
  brand?: string;
  moq?: string;
  safetyStockDays?: string;
  targetDOH?: string;
  sourceMapping?: string;
  vendorName?: string;
  vendorCode?: string;
  vendorContactEmail?: string;
  vendorContactPhone?: string;
  vendorLeadTimeDays?: string;
  vendorMinOrderQty?: string;
}

export interface ImportedSkuRowValidated {
  row: ImportedSkuRow;
  costPriceNum: number;
  sellingPriceNum: number;
  leadTimeDaysNum: number;
  moqNum: number;
  safetyStockDaysNum: number;
  targetDOHNum: number;
  sourceMappingObj: Record<string, string>;
  vendorLeadTimeDaysNum?: number;
  vendorMinOrderQtyNum?: number;
}

export interface RowValidationError {
  rowIndex: number; // 1-based for display
  message: string;
  field?: string;
}

export interface ParsedImportResult {
  rows: ImportedSkuRow[];
  errors: RowValidationError[];
}

// -----------------------------------------------------------------------------
// Parse CSV text into ImportedSkuRow[] with normalized headers
// -----------------------------------------------------------------------------

export function parseCsvToRows(csvText: string): ParsedImportResult {
  const errors: RowValidationError[] = [];
  let records: string[][];

  try {
    records = parse(csvText, {
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
      bom: true,
    }) as string[][];
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    errors.push({ rowIndex: 0, message: `CSV parse failed: ${err.message}` });
    return { rows: [], errors };
  }

  if (records.length === 0) {
    errors.push({ rowIndex: 0, message: "CSV has no rows" });
    return { rows: [], errors };
  }

  const headerRow = records[0] ?? [];
  const headerIndexMap = new Map<number, string>();

  headerRow.forEach((cell, i) => {
    const normalized = String(cell).trim().toLowerCase().replace(/\s+/g, "");
    const canonical = CSV_HEADER_MAP[normalized];
    if (canonical) {
      headerIndexMap.set(i, canonical);
    }
  });

  const requiredKeys = ["internalSKU", "name", "costPrice", "sellingPrice", "leadTimeDays"];
  const missingHeaders = requiredKeys.filter((k) => ![...headerIndexMap.values()].includes(k));
  if (missingHeaders.length > 0) {
    errors.push({
      rowIndex: 0,
      message: `Missing required column(s): ${missingHeaders.join(", ")}`,
    });
    return { rows: [], errors };
  }

  const rows: ImportedSkuRow[] = [];

  for (let i = 1; i < records.length; i++) {
    const cells = records[i] ?? [];
    const row: Record<string, string> = {};
    headerIndexMap.forEach((canonical, colIndex) => {
      const value = cells[colIndex];
      row[canonical] = value !== undefined && value !== null ? String(value).trim() : "";
    });

    // Skip completely empty rows
    const hasAny = Object.values(row).some((v) => v.length > 0);
    if (!hasAny) continue;

    rows.push(row as unknown as ImportedSkuRow);
  }

  return { rows, errors };
}

// -----------------------------------------------------------------------------
// Validate a single row; return error list for that row
// -----------------------------------------------------------------------------

export function validateRow(row: ImportedSkuRow, rowIndex: number): RowValidationError[] {
  const errs: RowValidationError[] = [];
  const oneBased = rowIndex + 1;

  if (!row.internalSKU?.trim()) {
    errs.push({ rowIndex: oneBased, message: "internalSKU is required", field: "internalSKU" });
  }
  if (!row.name?.trim()) {
    errs.push({ rowIndex: oneBased, message: "name is required", field: "name" });
  }

  const costPrice = parseFloat(row.costPrice ?? "");
  if (Number.isNaN(costPrice) || costPrice < 0) {
    errs.push({
      rowIndex: oneBased,
      message: "costPrice must be a non-negative number",
      field: "costPrice",
    });
  }

  const sellingPrice = parseFloat(row.sellingPrice ?? "");
  if (Number.isNaN(sellingPrice) || sellingPrice < 0) {
    errs.push({
      rowIndex: oneBased,
      message: "sellingPrice must be a non-negative number",
      field: "sellingPrice",
    });
  }

  const leadTimeDays = parseInt(row.leadTimeDays ?? "", 10);
  if (Number.isNaN(leadTimeDays) || leadTimeDays < 1) {
    errs.push({
      rowIndex: oneBased,
      message: "leadTimeDays must be a positive integer",
      field: "leadTimeDays",
    });
  }

  if (row.sourceMapping?.trim()) {
    try {
      const parsed = JSON.parse(row.sourceMapping) as unknown;
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        errs.push({
          rowIndex: oneBased,
          message: "sourceMapping must be a JSON object",
          field: "sourceMapping",
        });
      }
    } catch {
      errs.push({
        rowIndex: oneBased,
        message: "sourceMapping contains invalid JSON",
        field: "sourceMapping",
      });
    }
  }

  // Optional numeric fields: invalid values are ignored (soft warning per plan), not fatal
  if (row.moq?.trim()) {
    const moq = parseInt(row.moq, 10);
    if (Number.isNaN(moq) || moq < 1) {
      errs.push({ rowIndex: oneBased, message: "moq must be a positive integer", field: "moq" });
    }
  }
  if (row.safetyStockDays?.trim()) {
    const v = parseInt(row.safetyStockDays, 10);
    if (Number.isNaN(v) || v < 0) {
      errs.push({
        rowIndex: oneBased,
        message: "safetyStockDays must be a non-negative integer",
        field: "safetyStockDays",
      });
    }
  }
  if (row.targetDOH?.trim()) {
    const v = parseInt(row.targetDOH, 10);
    if (Number.isNaN(v) || v < 1) {
      errs.push({
        rowIndex: oneBased,
        message: "targetDOH must be a positive integer",
        field: "targetDOH",
      });
    }
  }
  if (row.vendorLeadTimeDays?.trim()) {
    const v = parseInt(row.vendorLeadTimeDays, 10);
    if (Number.isNaN(v) || v < 0) {
      // Soft: ignore invalid vendor lead time
    }
  }
  if (row.vendorMinOrderQty?.trim()) {
    const v = parseInt(row.vendorMinOrderQty, 10);
    if (Number.isNaN(v) || v < 1) {
      // Soft: ignore invalid vendor MOQ
    }
  }

  return errs;
}

// -----------------------------------------------------------------------------
// Validate all rows and return validated rows + all errors
// -----------------------------------------------------------------------------

export function validateAllRows(
  rows: ImportedSkuRow[]
): { validRows: ImportedSkuRowValidated[]; errors: RowValidationError[] } {
  const errors: RowValidationError[] = [];
  const validRows: ImportedSkuRowValidated[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const rowErrors = validateRow(row, i);
    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
      continue;
    }

    const costPriceNum = parseFloat(row.costPrice!);
    const sellingPriceNum = parseFloat(row.sellingPrice!);
    const leadTimeDaysNum = parseInt(row.leadTimeDays!, 10);
    let sourceMappingObj: Record<string, string> = {};
    if (row.sourceMapping?.trim()) {
      try {
        const p = JSON.parse(row.sourceMapping) as Record<string, unknown>;
        if (p && typeof p === "object" && !Array.isArray(p)) {
          sourceMappingObj = Object.fromEntries(
            Object.entries(p).filter(
              (e): e is [string, string] => typeof e[0] === "string" && typeof e[1] === "string"
            )
          );
        }
      } catch {
        // already validated
      }
    }

    const moqNum = row.moq?.trim() ? parseInt(row.moq, 10) : 1;
    const safetyStockDaysNum = row.safetyStockDays?.trim()
      ? parseInt(row.safetyStockDays, 10)
      : 7;
    const targetDOHNum = row.targetDOH?.trim() ? parseInt(row.targetDOH, 10) : 30;
    const vendorLeadTimeDaysNum = row.vendorLeadTimeDays?.trim()
      ? parseInt(row.vendorLeadTimeDays, 10)
      : undefined;
    const vendorMinOrderQtyNum = row.vendorMinOrderQty?.trim()
      ? parseInt(row.vendorMinOrderQty, 10)
      : undefined;

    validRows.push({
      row,
      costPriceNum,
      sellingPriceNum,
      leadTimeDaysNum,
      moqNum: Number.isNaN(moqNum) || moqNum < 1 ? 1 : moqNum,
      safetyStockDaysNum: Number.isNaN(safetyStockDaysNum) || safetyStockDaysNum < 0 ? 7 : safetyStockDaysNum,
      targetDOHNum: Number.isNaN(targetDOHNum) || targetDOHNum < 1 ? 30 : targetDOHNum,
      sourceMappingObj,
      vendorLeadTimeDaysNum:
        vendorLeadTimeDaysNum !== undefined && !Number.isNaN(vendorLeadTimeDaysNum)
          ? vendorLeadTimeDaysNum
          : undefined,
      vendorMinOrderQtyNum:
        vendorMinOrderQtyNum !== undefined && !Number.isNaN(vendorMinOrderQtyNum) && vendorMinOrderQtyNum >= 1
          ? vendorMinOrderQtyNum
          : undefined,
    });
  }

  return { validRows, errors };
}

// -----------------------------------------------------------------------------
// Map validated row to Prisma SKU create data
// -----------------------------------------------------------------------------

export function mapToSkuCreateData(
  organizationId: string,
  v: ImportedSkuRowValidated
): Prisma.SKUCreateInput {
  const leadTimeDays =
    v.vendorLeadTimeDaysNum !== undefined ? v.vendorLeadTimeDaysNum : v.leadTimeDaysNum;
  const moq = v.vendorMinOrderQtyNum !== undefined ? v.vendorMinOrderQtyNum : v.moqNum;
  return {
    organization: { connect: { id: organizationId } },
    internalSKU: v.row.internalSKU!.trim(),
    name: v.row.name!.trim(),
    costPrice: v.costPriceNum,
    sellingPrice: v.sellingPriceNum,
    leadTimeDays,
    moq,
    safetyStockDays: v.safetyStockDaysNum,
    targetDOH: v.targetDOHNum,
    category: v.row.category?.trim() || undefined,
    brand: v.row.brand?.trim() || undefined,
    sourceMapping: v.sourceMappingObj,
  };
}

// -----------------------------------------------------------------------------
// Map validated row to Prisma SKU update data (only provided fields)
// -----------------------------------------------------------------------------

export function mapToSkuUpdateData(v: ImportedSkuRowValidated): Prisma.SKUUpdateInput {
  const leadTimeDays =
    v.vendorLeadTimeDaysNum !== undefined ? v.vendorLeadTimeDaysNum : v.leadTimeDaysNum;
  const moq = v.vendorMinOrderQtyNum !== undefined ? v.vendorMinOrderQtyNum : v.moqNum;
  return {
    name: v.row.name!.trim(),
    costPrice: v.costPriceNum,
    sellingPrice: v.sellingPriceNum,
    leadTimeDays,
    moq,
    safetyStockDays: v.safetyStockDaysNum,
    targetDOH: v.targetDOHNum,
    category: v.row.category?.trim() || undefined,
    brand: v.row.brand?.trim() || undefined,
    sourceMapping: v.sourceMappingObj,
  };
}
