"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableSkeleton } from "@/components/skeletons/table-skeleton";
import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { Search, RefreshCw, Plus, FileSpreadsheet } from "lucide-react";

type SkuListOutput = inferRouterOutputs<AppRouter>["sku"]["list"];

export default function CatalogClient({
  initialData,
}: {
  initialData: SkuListOutput;
}) {
  const [search, setSearch] = useState("");

  const { data, isLoading, refetch } = trpc.sku.list.useQuery(
    { search: search || undefined },
    {
      placeholderData: (prev) => prev,
      ...(search ? {} : { initialData }),
    }
  );

  const items = data?.items ?? [];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Catalog"
        subtitle="Master SKU catalog used to map external source SKUs (Fynd, Amazon, etc.)."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => refetch()}
              disabled={isLoading}
              className="h-10"
            >
              <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="outline" asChild className="h-10">
              <Link href="/catalog/import">
                <FileSpreadsheet className="mr-2 size-4 text-slate-soft" />
                Import CSV
              </Link>
            </Button>
            <Button asChild className="h-10">
              <Link href="/catalog/new">
                <Plus className="mr-1.5 size-4" />
                Add SKU
              </Link>
            </Button>
          </div>
        }
      />

      {/* Filters Panel */}
      <div className="sw-panel p-6 bg-surface space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <span className="mono-label">Filter Criteria</span>
          <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider">
            Live Query
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative min-w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-soft" />
            <Input
              type="text"
              placeholder="Search internal SKU or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-10 border-line bg-surface text-ink placeholder:text-slate-soft rounded-lg focus-visible:ring-accent-orange"
            />
          </div>
        </div>
      </div>

      {/* Catalog Table Panel */}
      <div className="space-y-4">
        {/* Manifest header bar */}
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="mono-label">Master SKU Registry</span>
            <span className="font-mono text-xs font-bold text-sw-slate bg-paper border border-line px-2.5 py-0.5 rounded-full">
              {items.length}
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-soft uppercase tracking-widest hidden md:inline">
            Status: Active Manifest
          </span>
        </div>

        <div className="sw-panel p-0 bg-surface overflow-hidden">
          {isLoading ? (
            <TableSkeleton columns={8} rows={6} />
          ) : items.length === 0 ? (
            <EmptyState
              variant={search ? "no-results" : "no-data"}
              entityName="SKUs"
              onAction={search ? undefined : () => {}}
              actionLabel="Add SKU"
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-paper border-b border-line">
                  <TableRow>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Internal SKU</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Name</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Category</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Brand</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Cost</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Price</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Fynd SKU</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((sku) => {
                    const sourceMapping = (sku.sourceMapping ??
                      {}) as Record<string, unknown>;
                    const fyndSku =
                      typeof sourceMapping.fynd === "string"
                        ? sourceMapping.fynd
                        : undefined;
                    return (
                      <TableRow key={sku.id} className="hover:bg-paper/30 transition-colors">
                        <TableCell className="font-mono text-xs text-ink font-semibold">
                          {sku.internalSKU}
                        </TableCell>
                        <TableCell className="text-ink font-medium whitespace-normal max-w-[300px]">
                          {sku.name}
                        </TableCell>
                        <TableCell className="text-sw-slate">
                          {sku.category ?? "—"}
                        </TableCell>
                        <TableCell className="text-sw-slate">
                          {sku.brand ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-sw-slate">
                          {sku.costPrice?.toString() ?? "0"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-sw-slate">
                          {sku.sellingPrice?.toString() ?? "0"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-soft">
                          {fyndSku ?? "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="text-xs h-8"
                          >
                            <Link href={`/catalog/${sku.id}/edit`}>Edit</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
