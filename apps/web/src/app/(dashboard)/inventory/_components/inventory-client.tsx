"use client";

import { useState, useEffect } from "react";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableSkeleton } from "@/components/skeletons/table-skeleton";
import { ABCBadge } from "@/components/badges/abc-badge";
import { toast } from "@/components/ui/sw-toast";
import { IntegrationSource } from "@prisma/client";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { RefreshCw, Search, AlertTriangle, Download } from "lucide-react";

type InventoryListOutput = inferRouterOutputs<AppRouter>["inventory"]["list"];
type WarehousesOutput = inferRouterOutputs<AppRouter>["inventory"]["warehouses"];

const SOURCE_LABELS: Record<IntegrationSource, string> = {
  [IntegrationSource.FYND_OMS]: "Fynd OMS",
  [IntegrationSource.AMAZON_SELLER]: "Amazon Seller",
  [IntegrationSource.AMAZON_VENDOR]: "Amazon Vendor",
  [IntegrationSource.SHOPIFY]: "Shopify",
  [IntegrationSource.WOOCOMMERCE]: "WooCommerce",
};

const getUnmappedCountFromError = (errorStr: string | null | undefined): number => {
  if (!errorStr) return 0;
  const match = errorStr.match(/(\d+)\s+SKUs?\s+not\s+found/i);
  return match ? parseInt(match[1] || "0", 10) : 0;
};

export default function InventoryClient({
  initialData,
  initialWarehouses,
}: {
  initialData: InventoryListOutput;
  initialWarehouses: WarehousesOutput;
}) {
  const [skuSearch, setSkuSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState<string>("");
  const [source, setSource] = useState<IntegrationSource | "">("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const filters = {
    skuSearch: skuSearch || undefined,
    warehouseId: warehouseId || undefined,
    source: source || undefined,
    lowStockOnly: lowStockOnly || undefined,
  };

  const hasFilters = skuSearch || warehouseId || source || lowStockOnly;

  const { data, refetch, isLoading } = trpc.inventory.list.useQuery(filters, {
    initialData,
  });
  const { data: warehouses } = trpc.inventory.warehouses.useQuery(undefined, {
    initialData: initialWarehouses,
  });
  const { data: integrationsData, refetch: refetchIntegrations } = trpc.integration.list.useQuery();
  const fyndIntegration = integrationsData?.items.find(
    (i) => i.source === IntegrationSource.FYND_OMS
  );

  const [activeSyncLogId, setActiveSyncLogId] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<{ unmappedCount: number } | null>(null);

  const seedMutation = trpc.inventory.seedFromCatalog.useMutation({
    onSuccess: (data) => {
      refetch();
      toast.success(data.message ?? `Inventory seeded from catalog.`);
    },
    onError: (err) => toast.error(err.message),
  });

  const syncMutation = trpc.integration.fynd.syncInventory.useMutation({
    onSuccess: (data) => {
      if (data?.syncLogId) {
        setActiveSyncLogId(data.syncLogId);
      } else {
        refetch();
        refetchIntegrations();
        toast.success("Inventory synced successfully");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const progressQuery = trpc.integration.fynd.getSyncProgress.useQuery(
    { syncLogId: activeSyncLogId ?? "" },
    {
      enabled: !!activeSyncLogId,
      refetchInterval: 1000,
    }
  );

  useEffect(() => {
    if (!progressQuery.data) return;
    const { status, unmappedCount, completedAt } = progressQuery.data;
    if (completedAt) {
      setActiveSyncLogId(null);
      refetch();
      refetchIntegrations();
      setSyncResult(progressQuery.data);
      if (status === "SUCCESS" || unmappedCount === 0) {
        toast.success("All SKUs mapped and synced successfully!");
        setSyncResult(null);
        syncMutation.reset();
      } else if (status === "PARTIAL_SUCCESS") {
        if (unmappedCount > 5) {
          toast.warning(`Inventory synced, but ${unmappedCount} SKUs not found in the Catalog.`);
        } else {
          toast.success("Inventory sync completed successfully!");
          setSyncResult(null);
          syncMutation.reset();
        }
      } else {
        toast.error("Inventory sync failed.");
      }
    }
  }, [progressQuery.data, refetch, refetchIntegrations]);

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        subtitle="View and manage current stock levels across channels."
        actions={
          <div className="flex items-center gap-2">
            <Button
              onClick={() => seedMutation.mutate()}
              disabled={seedMutation.isPending || syncMutation.isPending || !!activeSyncLogId}
              variant="outline"
              className="gap-2 h-9 text-sm border-line"
            >
              <Download className={`size-4 ${seedMutation.isPending ? "animate-bounce" : ""}`} />
              {seedMutation.isPending ? "Loading..." : "Load from Catalog"}
            </Button>
            <Button
              onClick={() => syncMutation.mutate({ async: true })}
              disabled={syncMutation.isPending || !!activeSyncLogId || seedMutation.isPending}
              className="sw-btn sw-btn-primary gap-2"
            >
              <RefreshCw className={`size-4 ${syncMutation.isPending || !!activeSyncLogId ? "animate-spin" : ""}`} />
              {syncMutation.isPending || !!activeSyncLogId ? "Syncing..." : "Sync from Fynd"}
            </Button>
          </div>
        }
      />

      {/* Sync warnings about unmapped catalog items */}
      {((syncResult && syncResult.unmappedCount > 5) ||
        (fyndIntegration?.lastSyncError &&
          fyndIntegration.lastSyncError.includes("not found in") &&
          getUnmappedCountFromError(fyndIntegration.lastSyncError) > 5)) && (
        <div className="sw-panel p-4 bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-3 rounded-lg animate-fade-in">
          <div className="flex items-center gap-2 font-semibold text-amber-800">
            <AlertTriangle className="size-4 shrink-0 text-amber-500" />
            <span>Unmapped catalog SKUs detected</span>
          </div>
          <p className="text-[11px]">
            {fyndIntegration?.lastSyncError && fyndIntegration.lastSyncError.includes("not found in")
              ? fyndIntegration.lastSyncError
              : `Inventory synced, but ${syncResult?.unmappedCount} SKUs were not found in the Catalog.`}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-amber-200/50">
            <Button
              size="sm"
              variant="outline"
              className="bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-800 text-[10px] h-6 px-2.5 rounded font-semibold"
              onClick={() => {
                syncMutation.mutate({ autoMap: true, async: true });
              }}
              disabled={syncMutation.isPending || !!activeSyncLogId}
            >
              {syncMutation.isPending || !!activeSyncLogId
                ? "Auto-Mapping..."
                : "Auto-Map & Sync SKUs"}
            </Button>
            <p className="text-[11px] text-slate-500">
              Add these SKUs in the catalog or click the button to automatically map them.
            </p>
          </div>
        </div>
      )}

      {/* Sync Progress Loading Bar */}
      {activeSyncLogId && progressQuery.data && (
        <div className="sw-panel p-5 bg-surface border border-line rounded-lg space-y-3 animate-fade-in">
          <div className="flex justify-between items-center text-xs font-mono text-ink">
            <span className="font-semibold text-accent-orange animate-pulse flex items-center gap-2">
              <RefreshCw className="size-3.5 animate-spin" />
              Syncing Inventory from Fynd...
            </span>
            <span>
              {progressQuery.data.recordsProcessed} / {progressQuery.data.total || "?"} SKUs ({progressQuery.data.total ? Math.round((progressQuery.data.recordsProcessed / progressQuery.data.total) * 100) : 0}%)
            </span>
          </div>
          <div className="w-full bg-paper border border-line h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-accent-orange h-full transition-all duration-300"
              style={{
                width: `${
                  progressQuery.data.total
                    ? Math.min(
                        100,
                        (progressQuery.data.recordsProcessed / progressQuery.data.total) * 100
                      )
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Filters Panel */}
      <div className="sw-panel p-6 bg-surface space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <span className="mono-label">Filter Criteria</span>
          <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider">
            Live Query
          </span>
        </div>
        <div className="flex flex-wrap gap-4 items-center">
          {/* SKU Search */}
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-soft" />
            <Input
              type="text"
              placeholder="Search SKU or name…"
              value={skuSearch}
              onChange={(e) => setSkuSearch(e.target.value)}
              className="pl-9 h-10 border-line bg-surface text-ink placeholder:text-slate-soft rounded-lg focus-visible:ring-accent-orange"
            />
          </div>

          {/* Warehouses Select */}
          <select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all"
          >
            <option value="">All warehouses</option>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>

          {/* Sources Select */}
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as IntegrationSource | "")}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all"
          >
            <option value="">All sources</option>
            {Object.entries(SOURCE_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          {/* Low Stock Checkbox */}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-sw-slate select-none">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="h-4 w-4 rounded border-line text-accent-orange focus:ring-accent-orange"
            />
            <span>Low stock (≤10 units)</span>
          </label>
        </div>
      </div>

      {/* Main Stock Table */}
      <div className="space-y-4">
        {/* Manifest header bar */}
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="mono-label">Stock Status List</span>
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
            <TableSkeleton columns={9} rows={6} />
          ) : items.length === 0 ? (
            <div className="p-10 text-center space-y-4">
              {hasFilters ? (
                <>
                  <p className="text-sm text-slate-soft">No inventory items match your filter criteria.</p>
                  <p className="text-xs text-slate-soft">Try adjusting your search or clearing filters.</p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-ink">No inventory records yet.</p>
                  <p className="text-xs text-slate-soft max-w-sm mx-auto">
                    Click <strong>Load from Catalog</strong> to instantly populate inventory with all
                    184 catalog SKUs (quantities start at 0), then click <strong>Sync from Fynd</strong>
                    to pull real stock levels.
                  </p>
                  <div className="flex justify-center gap-3 pt-2">
                    <Button
                      onClick={() => seedMutation.mutate()}
                      disabled={seedMutation.isPending}
                      variant="outline"
                      className="gap-2 text-sm"
                    >
                      <Download className={`size-4 ${seedMutation.isPending ? "animate-bounce" : ""}`} />
                      {seedMutation.isPending ? "Loading..." : "Load from Catalog"}
                    </Button>
                    <Button
                      onClick={() => syncMutation.mutate({ async: true })}
                      disabled={syncMutation.isPending || !!activeSyncLogId}
                      className="sw-btn sw-btn-primary gap-2"
                    >
                      <RefreshCw className={`size-4 ${syncMutation.isPending || !!activeSyncLogId ? "animate-spin" : ""}`} />
                      {syncMutation.isPending || !!activeSyncLogId ? "Syncing..." : "Sync from Fynd"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-paper border-b border-line">
                  <TableRow>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">SKU</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Product</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-center">ABC</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Warehouse</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">On Hand</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Reserved</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Available</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Source</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Last Sync</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((inv) => (
                    <TableRow key={inv.id} className="hover:bg-paper/30 transition-colors">
                      <TableCell className="font-mono text-xs text-ink font-semibold">
                        {inv.sku.internalSKU}
                      </TableCell>
                      <TableCell className="text-ink font-medium whitespace-normal max-w-[300px]">
                        {inv.sku.name}
                      </TableCell>
                      <TableCell className="text-center">
                        <ABCBadge value={inv.sku.abcClass} />
                      </TableCell>
                      <TableCell className="text-sw-slate">
                        {inv.warehouse.name} ({inv.warehouse.code})
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-sw-slate">
                        {inv.quantityOnHand}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-sw-slate">
                        {inv.quantityReserved}
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono text-xs font-bold ${
                          inv.quantityAvailable <= 10
                            ? "text-accent-orange"
                            : "text-teal"
                        }`}
                      >
                        {inv.quantityAvailable}
                      </TableCell>
                      <TableCell className="text-sw-slate">
                        {inv.lastSyncSource
                          ? SOURCE_LABELS[inv.lastSyncSource]
                          : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-soft">
                        {inv.lastSyncAt
                          ? new Date(inv.lastSyncAt).toLocaleString()
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
