import { z } from "zod";
import { router, protectedProcedure, memberProcedure } from "../trpc";
import { db } from "@/server/db";
import {
  parseCsvToRows,
  validateAllRows,
  mapToSkuCreateData,
  mapToSkuUpdateData,
  type ImportedSkuRow,
  type RowValidationError,
} from "@/server/lib/catalog-import";

const MAX_CSV_ROWS = 50_000;
const PREVIEW_ROW_LIMIT = 100;
const IMPORT_CHUNK_SIZE = 100;
const MAX_ERRORS_REPORTED = 50;

const conflictModeSchema = z.enum(["create-only", "update-only", "upsert"]);

export const skuImportRouter = router({
  parsePreview: protectedProcedure
    .input(
      z.object({
        csvText: z.string().min(1),
        conflictMode: conflictModeSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const { rows, errors: parseErrors } = parseCsvToRows(input.csvText);

      if (rows.length > MAX_CSV_ROWS) {
        return {
          rows: [],
          stats: {
            totalRows: rows.length,
            newCount: 0,
            existingCount: 0,
            invalidCount: rows.length,
          },
          errors: [
            {
              rowIndex: 0,
              message: `CSV exceeds maximum of ${MAX_CSV_ROWS} rows`,
            },
          ] as RowValidationError[],
        };
      }

      const { validRows, errors: validationErrors } = validateAllRows(rows);
      const allErrors = [...parseErrors, ...validationErrors];

      const internalSkus = validRows.map((v) => v.row.internalSKU!.trim());
      const existingSkus = await db.sKU.findMany({
        where: { organizationId, internalSKU: { in: internalSkus } },
        select: { internalSKU: true },
      });
      const existingSet = new Set(existingSkus.map((s) => s.internalSKU));

      type PreviewRow = ImportedSkuRow & { status: "new" | "existing" };
      const previewRows: PreviewRow[] = validRows.slice(0, PREVIEW_ROW_LIMIT).map((v) => ({
        ...v.row,
        status: existingSet.has(v.row.internalSKU!.trim()) ? "existing" : "new",
      }));

      let newCount = 0;
      let existingCount = 0;
      for (const v of validRows) {
        if (existingSet.has(v.row.internalSKU!.trim())) existingCount++;
        else newCount++;
      }
      const invalidCount = rows.length - validRows.length;

      return {
        rows: previewRows,
        stats: {
          totalRows: rows.length,
          newCount,
          existingCount,
          invalidCount,
        },
        errors: allErrors,
      };
    }),

  runImport: memberProcedure
    .input(
      z.object({
        csvText: z.string().min(1),
        conflictMode: conflictModeSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const organizationId = ctx.organizationId;
      if (!organizationId) {
        throw new Error("Organization context required");
      }

      const { rows, errors: parseErrors } = parseCsvToRows(input.csvText);

      if (rows.length > MAX_CSV_ROWS) {
        return {
          createdCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          errorCount: rows.length,
          errors: [
            { rowIndex: 0, message: `CSV exceeds maximum of ${MAX_CSV_ROWS} rows` },
          ] as RowValidationError[],
        };
      }

      const { validRows, errors: validationErrors } = validateAllRows(rows);
      const reportableErrors: RowValidationError[] = [
        ...parseErrors,
        ...validationErrors.slice(0, MAX_ERRORS_REPORTED),
      ];
      if (validationErrors.length > MAX_ERRORS_REPORTED) {
        reportableErrors.push({
          rowIndex: 0,
          message: `... and ${validationErrors.length - MAX_ERRORS_REPORTED} more validation errors`,
        });
      }

      let createdCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      let errorCount = validationErrors.length;

      const vendorCache = new Map<string, string>(); // vendorName -> vendorId

      for (let i = 0; i < validRows.length; i += IMPORT_CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + IMPORT_CHUNK_SIZE);

        for (const v of chunk) {
          try {
            const internalSKU = v.row.internalSKU!.trim();
            const existing = await db.sKU.findFirst({
              where: { organizationId, internalSKU },
            });

            if (v.row.vendorName?.trim()) {
              const vendorName = v.row.vendorName.trim();
              let vendorId = vendorCache.get(vendorName);
              if (!vendorId) {
                let vendor = await db.vendor.findFirst({
                  where: { organizationId, name: vendorName },
                });
                if (!vendor) {
                  vendor = await db.vendor.create({
                    data: {
                      organizationId,
                      name: vendorName,
                      contactEmail: v.row.vendorContactEmail?.trim() || undefined,
                      contactPhone: v.row.vendorContactPhone?.trim() || undefined,
                    },
                  });
                }
                vendorId = vendor.id;
                vendorCache.set(vendorName, vendor.id);
              }
            }

            if (input.conflictMode === "create-only") {
              if (existing) {
                skippedCount++;
                continue;
              }
              await db.sKU.create({
                data: mapToSkuCreateData(organizationId, v),
              });
              createdCount++;
            } else if (input.conflictMode === "update-only") {
              if (!existing) {
                skippedCount++;
                continue;
              }
              await db.sKU.update({
                where: { id: existing.id },
                data: mapToSkuUpdateData(v),
              });
              updatedCount++;
            } else {
              // upsert
              if (existing) {
                await db.sKU.update({
                  where: { id: existing.id },
                  data: mapToSkuUpdateData(v),
                });
                updatedCount++;
              } else {
                await db.sKU.create({
                  data: mapToSkuCreateData(organizationId, v),
                });
                createdCount++;
              }
            }
          } catch (err) {
            errorCount++;
            const msg = err instanceof Error ? err.message : String(err);
            if (reportableErrors.length < MAX_ERRORS_REPORTED) {
              const rowIndex = i + chunk.indexOf(v) + 2;
              reportableErrors.push({
                rowIndex: Number.isNaN(rowIndex) ? i + 2 : rowIndex,
                message: msg,
              });
            }
          }
        }
      }

      return {
        createdCount,
        updatedCount,
        skippedCount,
        errorCount,
        errors: reportableErrors,
      };
    }),
});
