"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import {
  buildCatalogImportTemplateCsv,
  catalogImportTemplateFilename,
  downloadTextFile,
  type CatalogImportConflictMode,
} from "@/lib/catalog-import-template";

type ConflictMode = CatalogImportConflictMode;

interface PreviewRow {
  internalSKU: string;
  name: string;
  status: "new" | "existing";
  vendorName?: string;
}

interface PreviewResult {
  rows: PreviewRow[];
  stats: {
    totalRows: number;
    newCount: number;
    existingCount: number;
    invalidCount: number;
  };
  errors: { rowIndex: number; message: string; field?: string }[];
}

export default function CatalogImportPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvText, setCsvText] = useState("");
  const [conflictMode, setConflictMode] = useState<ConflictMode>("upsert");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importResult, setImportResult] = useState<{
    createdCount: number;
    updatedCount: number;
    skippedCount: number;
    errorCount: number;
    errors: { rowIndex: number; message: string }[];
  } | null>(null);
  const [errorsExpanded, setErrorsExpanded] = useState(true);

  const parsePreviewMutation = trpc.skuImport.parsePreview.useMutation({
    onSuccess: (data) => {
      setPreview(data);
      setImportResult(null);
    },
  });

  const runImportMutation = trpc.skuImport.runImport.useMutation({
    onSuccess: (data) => {
      setImportResult(data);
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setCsvText(text);
      setPreview(null);
      setImportResult(null);
    };
    reader.readAsText(file, "UTF-8");
  };

  const handlePreview = () => {
    if (!csvText.trim()) return;
    parsePreviewMutation.mutate({ csvText, conflictMode });
  };

  const handleRunImport = () => {
    if (!csvText.trim()) return;
    runImportMutation.mutate({ csvText, conflictMode });
  };

  const handleDownloadTemplate = (mode: ConflictMode) => {
    downloadTextFile(catalogImportTemplateFilename(mode), buildCatalogImportTemplateCsv(mode));
  };

  const hasFatalErrors =
    preview && preview.errors.some((e) => e.rowIndex === 0);
  const validRowCount =
    preview ? preview.stats.newCount + preview.stats.existingCount : 0;
  const canRunImport =
    preview &&
    !hasFatalErrors &&
    validRowCount > 0 &&
    !parsePreviewMutation.isError;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Import CSV</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload a CSV to create or update master SKUs. Choose how to handle existing SKUs.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/catalog">Back to Catalog</Link>
        </Button>
      </div>

      {/* Upload section */}
      <div className="rounded-lg border bg-card p-4 space-y-4">
        <h2 className="text-sm font-medium">Upload & options</h2>
        <div className="rounded-md border border-dashed bg-muted/20 p-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            Column layout is the same for every conflict mode. Example rows differ: use{" "}
            <span className="font-medium text-foreground">Create only</span> for new SKUs,{" "}
            <span className="font-medium text-foreground">Update only</span> with internal SKUs that
            already exist, and <span className="font-medium text-foreground">Upsert</span> for either.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              onClick={() => handleDownloadTemplate("create-only")}
            >
              <Download className="size-3.5 shrink-0" aria-hidden />
              Template: Create only
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              onClick={() => handleDownloadTemplate("update-only")}
            >
              <Download className="size-3.5 shrink-0" aria-hidden />
              Template: Update only
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              onClick={() => handleDownloadTemplate("upsert")}
            >
              <Download className="size-3.5 shrink-0" aria-hidden />
              Template: Upsert
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">CSV file</label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              onChange={handleFileChange}
              className="block w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-primary file:text-primary-foreground hover:file:bg-primary/90"
            />
          </div>
          <fieldset className="flex flex-wrap gap-4">
            <legend className="text-xs text-muted-foreground mb-1">Conflict mode</legend>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="conflictMode"
                checked={conflictMode === "create-only"}
                onChange={() => setConflictMode("create-only")}
                className="rounded-full border-input"
              />
              <span className="text-sm">Create only</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="conflictMode"
                checked={conflictMode === "update-only"}
                onChange={() => setConflictMode("update-only")}
                className="rounded-full border-input"
              />
              <span className="text-sm">Update only</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="conflictMode"
                checked={conflictMode === "upsert"}
                onChange={() => setConflictMode("upsert")}
                className="rounded-full border-input"
              />
              <span className="text-sm">Upsert</span>
            </label>
          </fieldset>
          <Button
            type="button"
            onClick={handlePreview}
            disabled={!csvText.trim() || parsePreviewMutation.isPending}
          >
            {parsePreviewMutation.isPending ? "Parsing…" : "Preview"}
          </Button>
        </div>
      </div>

      {/* Preview table */}
      {preview && (
        <div className="rounded-lg border bg-card overflow-hidden">
          <div className="p-4 border-b bg-muted/30">
            <h2 className="text-sm font-medium mb-2">Preview</h2>
            <div className="flex flex-wrap gap-4 text-sm">
              <span>Total rows: {preview.stats.totalRows}</span>
              <span className="text-green-600 dark:text-green-400">
                New SKUs: {preview.stats.newCount}
              </span>
              <span className="text-blue-600 dark:text-blue-400">
                Existing SKUs: {preview.stats.existingCount}
              </span>
              {preview.stats.invalidCount > 0 && (
                <span className="text-destructive">Invalid: {preview.stats.invalidCount}</span>
              )}
            </div>
          </div>

          {preview.errors.length > 0 && (
            <div className="border-b p-4">
              <button
                type="button"
                onClick={() => setErrorsExpanded(!errorsExpanded)}
                className="text-sm font-medium text-destructive hover:underline flex items-center gap-1"
              >
                {errorsExpanded ? "▼" : "▶"} Validation errors ({preview.errors.length})
              </button>
              {errorsExpanded && (
                <ul className="mt-2 text-sm text-muted-foreground list-disc list-inside space-y-0.5 max-h-40 overflow-y-auto">
                  {preview.errors.map((err, i) => (
                    <li key={i}>
                      Row {err.rowIndex}: {err.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {preview.rows.length > 0 ? (
            <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                  <tr className="border-b">
                    <th className="px-4 py-2 text-left font-medium">Internal SKU</th>
                    <th className="px-4 py-2 text-left font-medium">Name</th>
                    <th className="px-4 py-2 text-left font-medium">Status</th>
                    <th className="px-4 py-2 text-left font-medium">Vendor</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, i) => (
                    <tr key={i} className="border-b hover:bg-muted/40">
                      <td className="px-4 py-2 font-mono text-xs">{row.internalSKU || "—"}</td>
                      <td className="px-4 py-2">{row.name || "—"}</td>
                      <td className="px-4 py-2">
                        <span
                          className={
                            row.status === "new"
                              ? "text-green-600 dark:text-green-400"
                              : "text-blue-600 dark:text-blue-400"
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {row.vendorName || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No valid rows to preview.
            </div>
          )}

          <div className="p-4 border-t flex justify-end">
            <Button
              onClick={handleRunImport}
              disabled={!canRunImport || runImportMutation.isPending}
            >
              {runImportMutation.isPending ? "Importing…" : "Run import"}
            </Button>
          </div>
        </div>
      )}

      {/* Import result */}
      {importResult && (
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <h2 className="text-sm font-medium">Import complete</h2>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="text-green-600 dark:text-green-400">
              Created: {importResult.createdCount}
            </span>
            <span className="text-blue-600 dark:text-blue-400">
              Updated: {importResult.updatedCount}
            </span>
            <span className="text-muted-foreground">Skipped: {importResult.skippedCount}</span>
            {importResult.errorCount > 0 && (
              <span className="text-destructive">Errors: {importResult.errorCount}</span>
            )}
          </div>
          {importResult.errors.length > 0 && (
            <ul className="text-sm text-muted-foreground list-disc list-inside max-h-32 overflow-y-auto">
              {importResult.errors.slice(0, 20).map((e, i) => (
                <li key={i}>
                  Row {e.rowIndex}: {e.message}
                </li>
              ))}
              {importResult.errors.length > 20 && (
                <li>… and {importResult.errors.length - 20} more</li>
              )}
            </ul>
          )}
          <Button asChild>
            <Link href="/catalog">Back to Catalog</Link>
          </Button>
        </div>
      )}

      {parsePreviewMutation.isError && (
        <p className="text-sm text-destructive">
          Preview failed: {parsePreviewMutation.error.message}
        </p>
      )}
      {runImportMutation.isError && (
        <p className="text-sm text-destructive">
          Import failed: {runImportMutation.error.message}
        </p>
      )}
    </div>
  );
}
