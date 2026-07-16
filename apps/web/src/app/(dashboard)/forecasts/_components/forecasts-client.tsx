"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { formatCurrency } from "utils/client";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { Play, TrendingUp, Award, AlertTriangle, CheckCircle, FilePlus } from "lucide-react";

type ForecastListOutput = inferRouterOutputs<AppRouter>["forecast"]["list"];
type ReorderRecsOutput = inferRouterOutputs<AppRouter>["forecast"]["reorderRecommendations"];

interface ForecastsClientProps {
  initialForecasts: ForecastListOutput;
  initialReorderRecs: ReorderRecsOutput;
}

export default function ForecastsClient({
  initialForecasts,
  initialReorderRecs,
}: ForecastsClientProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showCreatePO, setShowCreatePO] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");

  const buildMutation = trpc.demand.buildDemandHistory.useMutation();
  const abcMutation = trpc.demand.runABCClassification.useMutation();
  const generateMutation = trpc.forecast.generate.useMutation();
  const createPOMutation = trpc.purchaseOrder.createFromReorder.useMutation({
    onSuccess: () => {
      setShowCreatePO(false);
      setSelectedIds(new Set());
      setVendorId("");
      setExpectedDate("");
    },
  });

  const { data: forecastData, refetch: refetchForecasts } =
    trpc.forecast.list.useQuery({ limit: 50 }, { initialData: initialForecasts });
  const { data: reorderData, refetch: refetchReorder } =
    trpc.forecast.reorderRecommendations.useQuery({ limit: 25 }, { initialData: initialReorderRecs });
  const { data: vendors } = trpc.vendor.list.useQuery({ activeOnly: true });

  const lastForecastGeneratedAt =
    forecastData?.items[0]?.generatedAt ??
    forecastData?.items[forecastData.items.length - 1]?.generatedAt;

  const handleGenerate = () => {
    generateMutation.mutate(undefined, {
      onSuccess: () => {
        refetchForecasts();
        refetchReorder();
      },
    });
  };

  const toggleSelect = (inventoryId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(inventoryId)) next.delete(inventoryId);
      else next.add(inventoryId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!reorderData?.items.length) return;
    if (selectedIds.size === reorderData.items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(reorderData.items.map((r) => r.inventoryId)));
    }
  };

  const selectedItems =
    reorderData?.items.filter((r) => selectedIds.has(r.inventoryId)) ?? [];
  const itemsBySku = selectedItems.reduce(
    (acc, r) => {
      const q = acc.get(r.skuId) ?? 0;
      acc.set(r.skuId, q + r.recommendedQty);
      return acc;
    },
    new Map<string, number>()
  );
  const poItems = Array.from(itemsBySku.entries()).map(([skuId, quantity]) => ({
    skuId,
    quantity,
  }));
  const totalEstCost = selectedItems.reduce((s, r) => s + r.estimatedCost, 0);

  const handleCreatePO = () => {
    if (!vendorId || poItems.length === 0) return;
    createPOMutation.mutate({
      vendorId,
      expectedDate: expectedDate ? new Date(expectedDate) : undefined,
      items: poItems,
    });
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Forecasts"
        subtitle={
          lastForecastGeneratedAt
            ? `Demand forecasting. Last update: ${new Date(lastForecastGeneratedAt).toLocaleString()}`
            : "Demand forecasting and reorder recommendations."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => buildMutation.mutate({})}
              disabled={buildMutation.isPending}
              className="h-10 text-xs"
            >
              <TrendingUp className="mr-1.5 size-3.5 text-slate-soft" />
              {buildMutation.isPending ? "Building…" : "Build Demand History"}
            </Button>
            <Button
              variant="outline"
              onClick={() => abcMutation.mutate({})}
              disabled={abcMutation.isPending}
              className="h-10 text-xs"
            >
              <Award className="mr-1.5 size-3.5 text-slate-soft" />
              {abcMutation.isPending ? "Classifying…" : "Run ABC Classification"}
            </Button>
            <Button
              onClick={handleGenerate}
              disabled={generateMutation.isPending}
              className="h-10 text-xs"
            >
              <Play className="mr-1.5 size-3.5" />
              {generateMutation.isPending ? "Generating…" : "Generate Forecasts"}
            </Button>
          </div>
        }
      />

      {/* Mutation Notifications */}
      {buildMutation.isSuccess && (
        <div className="sw-panel p-4 bg-teal-soft/20 border border-teal/20 text-ink text-sm flex items-center gap-3 animate-fade-in">
          <CheckCircle className="size-5 text-teal shrink-0" />
          <div>
            Built demand history: <span className="font-mono font-semibold">{buildMutation.data.upserted}</span> records from{" "}
            <span className="font-mono font-semibold">{buildMutation.data.ordersProcessed}</span> orders.
          </div>
        </div>
      )}

      {abcMutation.isSuccess && (
        <div className="sw-panel p-4 bg-teal-soft/20 border border-teal/20 text-ink text-sm flex items-center gap-3 animate-fade-in">
          <CheckCircle className="size-5 text-teal shrink-0" />
          <div>
            ABC classification complete: <span className="font-mono font-semibold">{abcMutation.data.updated}</span> SKUs updated.
            (A: <span className="text-teal font-semibold">{abcMutation.data.classified.A}</span>, B: <span className="text-amber-500 font-semibold">{abcMutation.data.classified.B}</span>, C: <span className="text-slate-500 font-semibold">{abcMutation.data.classified.C}</span>).
          </div>
        </div>
      )}

      {generateMutation.isSuccess && (
        <div className="sw-panel p-4 bg-teal-soft/20 border border-teal/20 text-ink text-sm flex items-center gap-3 animate-fade-in">
          <CheckCircle className="size-5 text-teal shrink-0" />
          <div>
            Generated <span className="font-mono font-semibold">{generateMutation.data.generated}</span> forecasts for{" "}
            <span className="font-mono font-semibold">{generateMutation.data.skusProcessed}</span> SKUs
            {generateMutation.data.failed > 0 && ` (${generateMutation.data.failed} failed)`}.
          </div>
        </div>
      )}

      {(buildMutation.isError || abcMutation.isError || generateMutation.isError) && (
        <div className="sw-panel p-4 bg-accent-soft/20 border border-accent-orange/20 text-accent-orange text-sm flex items-center gap-3 animate-fade-in">
          <AlertTriangle className="size-5 text-accent-orange shrink-0" />
          <div>
            {buildMutation.error?.message ?? abcMutation.error?.message ?? generateMutation.error?.message}
          </div>
        </div>
      )}

      {createPOMutation.isSuccess && (
        <div className="sw-panel p-4 bg-teal-soft/20 border border-teal/20 text-ink text-sm flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle className="size-5 text-teal shrink-0" />
            <span>Purchase order created successfully.</span>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/purchase-orders">View Purchase Orders</Link>
          </Button>
        </div>
      )}

      {createPOMutation.isError && (
        <div className="sw-panel p-4 bg-accent-soft/20 border border-accent-orange/20 text-accent-orange text-sm flex items-center gap-3 animate-fade-in">
          <AlertTriangle className="size-5 text-accent-orange shrink-0" />
          <div>{createPOMutation.error.message}</div>
        </div>
      )}

      {/* Reorder Recommendations */}
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="mono-label">Reorder Recommendations</span>
            {reorderData && reorderData.total > 0 && (
              <span className="font-mono text-xs font-bold text-sw-slate bg-paper border border-line px-2.5 py-0.5 rounded-full">
                {reorderData.total}
              </span>
            )}
          </div>
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-sw-slate font-medium">
                {selectedIds.size} items selected · Est. total:{" "}
                <span className="font-mono font-bold text-ink">{formatCurrency(totalEstCost)}</span>
              </span>
              <Button
                size="sm"
                onClick={() => setShowCreatePO((s) => !s)}
                className="h-8 py-1 px-3 text-xs"
              >
                <FilePlus className="mr-1 size-3.5" />
                {showCreatePO ? "Cancel" : "Build PO"}
              </Button>
            </div>
          )}
        </div>

        {/* PO Form Drawer style inline panel */}
        {showCreatePO && selectedIds.size > 0 && (
          <div className="sw-panel p-6 bg-paper border border-line space-y-4 animate-fade-in">
            <div className="border-b border-line pb-2">
              <h3 className="text-sm font-semibold text-ink font-display">Generate Bulk Purchase Order</h3>
              <p className="text-xs text-sw-slate mt-0.5">Generate purchase manifests for chosen partners.</p>
            </div>
            <div className="flex flex-wrap gap-4 items-end">
              <div className="space-y-1.5 min-w-[200px]">
                <label className="block text-xs font-medium text-sw-slate">Supplier Partner *</label>
                <select
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent-orange focus:ring-1 focus:ring-accent-orange transition-all"
                >
                  <option value="">Select vendor</option>
                  {vendors?.items.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 min-w-[200px]">
                <label className="block text-xs font-medium text-sw-slate">Expected Delivery</label>
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent-orange focus:ring-1 focus:ring-accent-orange transition-all"
                />
              </div>
              <Button
                onClick={handleCreatePO}
                disabled={createPOMutation.isPending || !vendorId || poItems.length === 0}
                className="h-10"
              >
                {createPOMutation.isPending ? "Creating PO…" : "Create Purchase Order"}
              </Button>
            </div>
            {vendors?.items.length === 0 && (
              <p className="text-[11px] text-accent-orange">
                Please add vendors on the{" "}
                <Link href="/vendors" className="underline font-medium">
                  Vendors
                </Link>{" "}
                page before trying to build a PO.
              </p>
            )}
          </div>
        )}

        <div className="sw-panel p-0 bg-surface overflow-hidden">
          {!reorderData?.items.length ? (
            <div className="p-12 text-center text-sm text-sw-slate">
              No reorder recommendations. Run classification and generate forecasts.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-paper border-b border-line">
                  <tr>
                    <th className="px-4 py-3.5 text-left font-medium w-10">
                      <input
                        type="checkbox"
                        checked={
                          reorderData.items.length > 0 &&
                          selectedIds.size === reorderData.items.length
                        }
                        onChange={toggleSelectAll}
                        className="rounded border-line text-accent-orange focus:ring-accent-orange"
                      />
                    </th>
                    <th className="px-4 py-3.5 text-left font-mono text-xs font-bold text-ink">SKU</th>
                    <th className="px-4 py-3.5 text-left font-mono text-xs font-bold text-ink">Product</th>
                    <th className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink">ABC</th>
                    <th className="px-4 py-3.5 text-left font-mono text-xs font-bold text-ink">Warehouse</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Stock</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Reorder At</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Recommend</th>
                    <th className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink">Urgency</th>
                    <th className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink">Confidence</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {reorderData.items.map((r) => (
                    <tr key={r.inventoryId} className="hover:bg-paper/30 transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(r.inventoryId)}
                          onChange={() => toggleSelect(r.inventoryId)}
                          className="rounded border-line text-accent-orange focus:ring-accent-orange"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                        {r.sku.internalSKU}
                      </td>
                      <td className="px-4 py-3 text-ink font-medium">{r.sku.name}</td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                            r.sku.abcClass === "A"
                              ? "bg-emerald-100 text-emerald-800"
                              : r.sku.abcClass === "B"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {r.sku.abcClass}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sw-slate">
                        {r.warehouse.name} ({r.warehouse.code})
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-sw-slate">
                        {r.quantityAvailable}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-sw-slate">
                        {r.reorderPoint}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-ink">
                        {r.recommendedQty}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded px-2.5 py-0.5 text-[10px] font-mono font-bold tracking-wide uppercase ${
                            r.urgency === "critical"
                              ? "bg-red-100 text-red-800"
                              : r.urgency === "high"
                                ? "bg-orange-100 text-orange-800"
                                : r.urgency === "medium"
                                  ? "bg-amber-100 text-amber-850"
                                  : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {r.urgency}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {r.lowConfidence ? (
                          <span className="inline-flex rounded px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-amber-100 text-amber-800">
                            Low
                          </span>
                        ) : (
                          <span className="inline-flex rounded px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800">
                            {r.forecastConfidence !== undefined
                              ? `${Math.round(r.forecastConfidence * 100)}%`
                              : "High"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-sw-slate">
                        {formatCurrency(r.estimatedCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Forecasts */}
      <div className="space-y-4">
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <span className="mono-label">Recent Forecast Calculations</span>
          <span className="font-mono text-[10px] text-slate-soft uppercase tracking-widest hidden md:inline">
            Aggregate View
          </span>
        </div>

        <div className="sw-panel p-0 bg-surface overflow-hidden">
          {forecastData?.items.length === 0 ? (
            <div className="p-12 text-center text-sm text-sw-slate">
              No forecasts found. Run classification and generate forecasts.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-paper border-b border-line">
                  <tr>
                    <th className="px-4 py-3.5 text-left font-mono text-xs font-bold text-ink">SKU</th>
                    <th className="px-4 py-3.5 text-left font-mono text-xs font-bold text-ink">Product</th>
                    <th className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink">ABC</th>
                    <th className="px-4 py-3.5 text-left font-mono text-xs font-bold text-ink">Forecast Date</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Horizon</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Predicted</th>
                    <th className="px-4 py-3.5 text-right font-mono text-xs font-bold text-ink">Lower–Upper bounds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {forecastData?.items.map((f) => (
                    <tr key={f.id} className="hover:bg-paper/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                        {f.sku.internalSKU}
                      </td>
                      <td className="px-4 py-3 text-ink font-medium">{f.sku.name}</td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                            f.sku.abcClass === "A"
                              ? "bg-emerald-100 text-emerald-800"
                              : f.sku.abcClass === "B"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {f.sku.abcClass}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sw-slate">
                        {new Date(f.forecastDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-sw-slate">{f.horizon}d</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-ink">
                        {f.predictedDemand.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-soft">
                        {f.lowerBound.toFixed(0)}–{f.upperBound.toFixed(0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
