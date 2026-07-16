import { describe, it, expect } from "vitest";
import { parseCsvToRows, validateAllRows } from "@/server/lib/catalog-import";
import {
  buildCatalogImportTemplateCsv,
  catalogImportTemplateFilename,
  type CatalogImportConflictMode,
} from "./catalog-import-template";

const modes: CatalogImportConflictMode[] = ["create-only", "update-only", "upsert"];

describe("catalog-import-template", () => {
  it.each(modes)("parses and validates %s template", (mode) => {
    const csv = buildCatalogImportTemplateCsv(mode);
    const { rows, errors } = parseCsvToRows(csv);
    expect(errors).toHaveLength(0);
    expect(rows).toHaveLength(1);
    const { errors: vErrs } = validateAllRows(rows);
    expect(vErrs).toHaveLength(0);
  });

  it("uses expected filenames", () => {
    expect(catalogImportTemplateFilename("create-only")).toBe(
      "supplywise-catalog-import-create-only-template.csv"
    );
    expect(catalogImportTemplateFilename("update-only")).toBe(
      "supplywise-catalog-import-update-only-template.csv"
    );
    expect(catalogImportTemplateFilename("upsert")).toBe(
      "supplywise-catalog-import-upsert-template.csv"
    );
  });
});
