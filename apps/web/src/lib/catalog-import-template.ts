/**
 * Catalog CSV templates for import — headers match server `catalog-import` CSV_HEADER_MAP
 * (normalized: lowercase, spaces removed). Conflict mode does not change columns; only import behavior differs.
 */

export type CatalogImportConflictMode = "create-only" | "update-only" | "upsert";

/** Display headers in parser-supported form (spacing/case-insensitive). */
export const CATALOG_IMPORT_CSV_HEADERS = [
  "Internal SKU",
  "Name",
  "Cost Price",
  "Selling Price",
  "Lead Time Days",
  "Category",
  "Brand",
  "MOQ",
  "Safety Stock Days",
  "Target DOH",
  "Source Mapping",
  "Vendor Name",
  "Vendor Code",
  "Vendor Contact Email",
  "Vendor Contact Phone",
  "Vendor Lead Time Days",
  "Vendor Min Order Qty",
] as const;

function csvEscapeCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toCsvLine(cells: readonly string[]): string {
  return cells.map(csvEscapeCell).join(",");
}

const SOURCE_MAPPING_EXAMPLE = '{"fynd":"your-fynd-id","amazonSeller":"your-asin"}';

function exampleRowForMode(mode: CatalogImportConflictMode): readonly string[] {
  const base = [
    "12.50",
    "24.99",
    "14",
    "Electronics",
    "Example Brand",
    "10",
    "7",
    "30",
    SOURCE_MAPPING_EXAMPLE,
    "Example Vendor Inc",
    "VEND-001",
    "vendor@example.com",
    "+1-555-0100",
    "10",
    "5",
  ] as const;

  if (mode === "create-only") {
    return ["EXAMPLE-NEW-001", "Replace with your new product name", ...base];
  }
  if (mode === "update-only") {
    return [
      "YOUR-EXISTING-INTERNAL-SKU",
      "Replace with updated name and pricing",
      ...base,
    ];
  }
  return ["EXAMPLE-SKU-001", "New row creates; existing internal SKU updates", ...base];
}

export function buildCatalogImportTemplateCsv(mode: CatalogImportConflictMode): string {
  const headerLine = toCsvLine(CATALOG_IMPORT_CSV_HEADERS);
  const dataLine = toCsvLine(exampleRowForMode(mode));
  return `\uFEFF${headerLine}\n${dataLine}\n`;
}

export function catalogImportTemplateFilename(mode: CatalogImportConflictMode): string {
  const slug =
    mode === "create-only" ? "create-only" : mode === "update-only" ? "update-only" : "upsert";
  return `supplywise-catalog-import-${slug}-template.csv`;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
