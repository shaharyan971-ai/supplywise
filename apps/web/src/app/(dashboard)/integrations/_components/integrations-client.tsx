"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/badges/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sw-toast";
import { IntegrationSource, IntegrationStatus } from "@prisma/client";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { waitForAuth, guardPage } from "@/lib/rbac-client";
import { RefreshCw, Unlink, CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";

type IntegrationListOutput = inferRouterOutputs<AppRouter>["integration"]["list"];

const SOURCE_LABELS: Record<IntegrationSource, string> = {
  [IntegrationSource.FYND_OMS]: "Fynd OMS",
  [IntegrationSource.AMAZON_SELLER]: "Amazon SellerCentral",
  [IntegrationSource.AMAZON_VENDOR]: "Amazon VendorCentral",
  [IntegrationSource.SHOPIFY]: "Shopify Store",
  [IntegrationSource.WOOCOMMERCE]: "WooCommerce Store",
};

const getUnmappedCountFromError = (errorStr: string | null | undefined): number => {
  if (!errorStr) return 0;
  const match = errorStr.match(/(\d+)\s+SKUs?\s+not\s+found/i);
  return match ? parseInt(match[1] || "0", 10) : 0;
};

export default function IntegrationsClient({
  initialData,
}: {
  initialData: IntegrationListOutput;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showConnectForm, setShowConnectForm] = useState(false);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    async function checkAccess() {
      await waitForAuth();
      const ok = await guardPage(["OWNER", "ADMIN"]);
      setAllowed(ok);
    }
    checkAccess();
  }, []);

  const { data, isLoading, refetch } = trpc.integration.list.useQuery(
    undefined,
    {
      initialData,
      enabled: allowed === true,
    },
  );
  const connectMutation = trpc.integration.fynd.connect.useMutation({
    onSuccess: () => {
      refetch();
      setShowConnectForm(false);
      setUsername("");
      setPassword("");
      toast.success("Fynd OMS connected successfully");
    },
    onError: (err) => toast.error(err.message),
  });
  const disconnectMutation = trpc.integration.fynd.disconnect.useMutation({
    onSuccess: () => {
      refetch();
      toast.success("Fynd OMS disconnected");
    },
    onError: (err) => toast.error(err.message),
  });
  const syncOrdersMutation = trpc.integration.fynd.syncOrders.useMutation({
    onSuccess: (data) => {
      refetch();
      if (data?.unmappedCount > 0) {
        toast.warning(`Orders synced, but ${data.unmappedCount} SKUs not found in the Catalog.`);
      } else {
        toast.success("Orders synced successfully");
      }
    },
    onError: (err) => toast.error(err.message),
  });
  const [activeSyncLogId, setActiveSyncLogId] = useState<string | null>(null);

  const syncInventoryMutation = trpc.integration.fynd.syncInventory.useMutation({
    onSuccess: (data) => {
      if (data?.syncLogId) {
        setActiveSyncLogId(data.syncLogId);
      } else {
        refetch();
        toast.success("Inventory synced successfully");
      }
    },
    onError: (err) => toast.error(err.message),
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
      if (status === "SUCCESS" || unmappedCount === 0) {
        toast.success("All SKUs mapped and synced successfully!");
        syncInventoryMutation.reset();
        syncOrdersMutation.reset();
      } else if (status === "PARTIAL_SUCCESS") {
        if (unmappedCount > 5) {
          toast.warning(`Inventory synced, but ${unmappedCount} SKUs not found in the Catalog.`);
        } else {
          toast.success("Inventory sync completed successfully!");
          syncInventoryMutation.reset();
          syncOrdersMutation.reset();
        }
      } else {
        toast.error("Inventory sync failed.");
      }
    }
  }, [progressQuery.data, refetch]);

  const fyndIntegration = data?.items.find(
    (i) => i.source === IntegrationSource.FYND_OMS
  );
  const isFyndConnected =
    fyndIntegration?.status === IntegrationStatus.ACTIVE;

  // ── Auth guard: render a skeleton while checking permissions ──
  if (allowed === null) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Checking access...">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="sw-panel p-6 bg-surface space-y-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-9 w-20 mt-2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Auth guard failed ──
  if (allowed === false) return null;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Integrations"
        subtitle="Connect Fynd OMS and other marketplace systems to sync inventory manifests and order registries."
      />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {/* Fynd OMS Card */}
        <div className="sw-panel p-6 bg-surface flex flex-col justify-between hover:border-accent-orange transition-all duration-200">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-display font-semibold text-ink">
                {SOURCE_LABELS[IntegrationSource.FYND_OMS]}
              </h4>
              <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider bg-paper border border-line px-2 py-0.5 rounded">
                OMS
              </span>
            </div>
            <p className="text-xs text-sw-slate">
              Sync sales orders and physical warehouse inventory levels directly from the Fynd marketplace platform.
            </p>

            <div className="pt-2">
              {isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-9 w-20" />
                </div>
              ) : !isFyndConnected ? (
                <div>
                  {showConnectForm ? (
                    <form
                      className="space-y-4 border border-line bg-paper/50 rounded-lg p-4 animate-fade-in"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (username.trim() && password.trim()) {
                          connectMutation.mutate({
                            username: username.trim(),
                            password: password.trim(),
                          });
                        }
                      }}
                    >
                      <div className="space-y-1">
                        <Label htmlFor="konnect-user" className="text-xs text-sw-slate">Konnect Username</Label>
                        <Input
                          id="konnect-user"
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Enter Konnect username"
                          className="h-9 border-line bg-surface text-ink text-xs focus-visible:ring-accent-orange"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="konnect-pass" className="text-xs text-sw-slate">Konnect Password</Label>
                        <Input
                          id="konnect-pass"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter Konnect password"
                          className="h-9 border-line bg-surface text-ink text-xs focus-visible:ring-accent-orange"
                        />
                      </div>
                      <div className="flex gap-2 pt-1">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            connectMutation.isPending ||
                            !username.trim() ||
                            !password.trim()
                          }
                          className="h-8 text-xs px-3"
                        >
                          {connectMutation.isPending ? "Connecting…" : "Connect"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setShowConnectForm(false);
                            setUsername("");
                            setPassword("");
                          }}
                          className="h-8 text-xs px-3"
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <Button
                      onClick={() => setShowConnectForm(true)}
                      disabled={connectMutation.isPending}
                      className="h-9 text-xs"
                    >
                      Connect Integration
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col gap-2 border border-line rounded-lg p-3.5 bg-paper/50">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase tracking-wider text-sw-slate">Status</span>
                      <StatusBadge value="ACTIVE" />
                    </div>
                    {fyndIntegration?.lastSyncAt && (
                      <div className="flex justify-between items-center text-[10px] text-slate-soft font-mono">
                        <span>LAST SYNC</span>
                        <span>{new Date(fyndIntegration.lastSyncAt).toLocaleString()}</span>
                      </div>
                    )}
                  </div>

                  {fyndIntegration?.lastSyncError && (
                    fyndIntegration.lastSyncError.includes("not found in") ? (
                      getUnmappedCountFromError(fyndIntegration.lastSyncError) > 5 ? (
                        <div className="sw-panel p-3.5 bg-amber-50 border border-amber-200 text-amber-905 text-xs space-y-3 rounded-lg animate-fade-in">
                          <div className="flex items-center gap-2 font-semibold text-amber-800">
                            <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                            <span>Unmapped catalog SKUs detected</span>
                          </div>
                          <p className="text-[11px]">{fyndIntegration.lastSyncError}</p>
                          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-amber-200/50">
                            <Button
                              size="sm"
                              variant="outline"
                              className="bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-800 text-[10px] h-6 px-2.5 rounded font-semibold"
                              onClick={() => {
                                syncInventoryMutation.mutate({ autoMap: true, async: true });
                              }}
                              disabled={syncInventoryMutation.isPending || !!activeSyncLogId}
                            >
                              {syncInventoryMutation.isPending || !!activeSyncLogId
                                ? "Auto-Mapping..."
                                : "Auto-Map & Sync SKUs"}
                            </Button>
                            <p className="text-[11px] text-slate-500">
                              Add or map these SKUs in the{" "}
                              <Link href="/catalog" className="underline font-semibold hover:text-ink">
                                Catalog
                              </Link>{" "}
                              or run auto-mapping.
                            </p>
                          </div>
                        </div>
                      ) : null
                    ) : (
                      <div className="sw-panel p-3 bg-accent-soft/20 border border-accent-orange/20 text-accent-orange text-xs flex items-center justify-between gap-2 animate-fade-in">
                        <div className="flex items-center gap-2 min-w-0">
                          <AlertTriangle className="size-4 shrink-0" />
                          <span className="truncate">
                            {fyndIntegration.lastSyncError?.includes("503") || fyndIntegration.lastSyncError?.includes("temporarily unavailable")
                              ? "Fynd server is temporarily unavailable. Retrying in 30 seconds..."
                              : fyndIntegration.lastSyncError}
                          </span>
                        </div>
                        {(fyndIntegration.lastSyncError?.includes("503") || fyndIntegration.lastSyncError?.includes("temporarily unavailable")) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="bg-white hover:bg-slate-50 border-accent-orange/20 text-accent-orange text-[10px] h-6 px-2.5 rounded font-semibold ml-auto shrink-0"
                            onClick={() => {
                              syncInventoryMutation.mutate({ async: true });
                            }}
                            disabled={syncInventoryMutation.isPending || !!activeSyncLogId}
                          >
                            {syncInventoryMutation.isPending || !!activeSyncLogId ? "Retrying..." : "Retry"}
                          </Button>
                        )}
                      </div>
                    )
                  )}
                      {/* Sync warnings about unmapped catalog items */}
                  {((syncOrdersMutation.data?.unmappedCount ?? 0) > 5 ||
                    (syncInventoryMutation.data?.unmappedCount ?? 0) > 5) && (
                    <div className="sw-panel p-3.5 bg-amber-50 border border-amber-200 text-amber-905 text-xs space-y-3 rounded-lg animate-fade-in">
                      <div className="flex items-center gap-2 font-semibold text-amber-800">
                        <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                        <span>Unmapped catalog SKUs detected</span>
                      </div>
                      
                      {syncOrdersMutation.data?.unmappedCount && (
                        <p className="text-[11px]">
                          Orders synced, but <span className="font-bold">{syncOrdersMutation.data.unmappedCount}</span> SKUs not found in the Catalog.
                        </p>
                      )}
                      {syncInventoryMutation.data?.unmappedCount && (
                        <p className="text-[11px]">
                          Inventory synced, but <span className="font-bold">{syncInventoryMutation.data.unmappedCount}</span> SKUs not found in the Catalog.
                        </p>
                      )}
                      
                      <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-amber-200/50">
                        <Button
                          size="sm"
                          variant="outline"
                          className="bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-800 text-[10px] h-6 px-2.5 rounded font-semibold"
                          onClick={() => {
                            syncInventoryMutation.mutate({ autoMap: true, async: true });
                          }}
                          disabled={syncInventoryMutation.isPending || !!activeSyncLogId}
                        >
                          {syncInventoryMutation.isPending || !!activeSyncLogId
                            ? "Auto-Mapping..."
                            : "Auto-Map & Sync SKUs"}
                        </Button>
                        <p className="text-[11px] text-slate-500">
                          Add or map these SKUs in the{" "}
                          <Link href="/catalog" className="underline font-semibold hover:text-ink">
                            Catalog
                          </Link>{" "}
                          or run auto-mapping.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Progress Indicator */}
                  {activeSyncLogId && progressQuery.data && (
                    <div className="space-y-2 py-2 border-t border-line animate-fade-in">
                      <div className="flex justify-between text-xs font-mono text-ink">
                        <span className="font-semibold text-accent-orange animate-pulse">Syncing Inventory...</span>
                        <span>
                          {progressQuery.data.recordsProcessed} / {progressQuery.data.total || "?"} SKUs
                        </span>
                      </div>
                      <div className="w-full bg-paper border border-line h-2 rounded-full overflow-hidden">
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

                  {/* Trigger Sync Actions */}
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => syncOrdersMutation.mutate({})}
                      disabled={syncOrdersMutation.isPending || !!activeSyncLogId}
                      className="h-8 text-xs"
                    >
                      <RefreshCw className={`mr-1 size-3.5 ${syncOrdersMutation.isPending ? "animate-spin" : ""}`} />
                      Sync Orders
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => syncInventoryMutation.mutate({ async: true })}
                      disabled={syncInventoryMutation.isPending || !!activeSyncLogId}
                      className="h-8 text-xs min-w-[120px]"
                    >
                      {activeSyncLogId ? (
                        <>
                          <RefreshCw className="mr-1 size-3.5 animate-spin" />
                          Syncing ({progressQuery.data && progressQuery.data.total ? Math.round((progressQuery.data.recordsProcessed / progressQuery.data.total) * 100) : 0}%)
                        </>
                      ) : (
                        <>
                          <RefreshCw className="mr-1 size-3.5" />
                          Sync Inventory
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs text-destructive hover:bg-red-50 hover:text-destructive shrink-0"
                      onClick={() => {
                        if (window.confirm("Disconnect Fynd integration?")) {
                          disconnectMutation.mutate();
                        }
                      }}
                      disabled={disconnectMutation.isPending || !!activeSyncLogId}
                    >
                      <Unlink className="mr-1 size-3.5" />
                      Disconnect
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Amazon Seller Central Card (Coming Soon) */}
        <div className="sw-panel p-6 bg-surface flex flex-col justify-between opacity-50 select-none">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-display font-semibold text-ink">
                {SOURCE_LABELS[IntegrationSource.AMAZON_SELLER]}
              </h4>
              <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider bg-paper border border-line px-2 py-0.5 rounded">
                API
              </span>
            </div>
            <p className="text-xs text-sw-slate">
              Sync orders and FBA warehouse inventory profiles from your Amazon SellerCentral registry.
            </p>
          </div>
          <div className="pt-6 border-t border-line mt-6">
            <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider block">
              STATUS: COMING SOON
            </span>
          </div>
        </div>

        {/* Amazon Vendor Central Card (Coming Soon) */}
        <div className="sw-panel p-6 bg-surface flex flex-col justify-between opacity-50 select-none">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-display font-semibold text-ink">
                {SOURCE_LABELS[IntegrationSource.AMAZON_VENDOR]}
              </h4>
              <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider bg-paper border border-line px-2 py-0.5 rounded">
                EDI
              </span>
            </div>
            <p className="text-xs text-sw-slate">
              Sync direct purchase orders and advance shipping notifications from Amazon Retail central pipelines.
            </p>
          </div>
          <div className="pt-6 border-t border-line mt-6">
            <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider block">
              STATUS: COMING SOON
            </span>
          </div>
        </div>
      </div>

      {/* Fynd OMS sync routing helper banner */}
      {isFyndConnected && (
        <div className="sw-panel p-5 bg-teal-soft/10 border border-teal/20 text-xs text-ink flex items-center justify-between rounded-xl animate-fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="size-5 text-teal shrink-0" />
            <p className="leading-relaxed">
              Sales orders synced from Fynd OMS will automatically spawn listings on your{" "}
              <Link href="/orders" className="text-teal font-semibold underline hover:text-ink">
                Orders
              </Link>{" "}
              manifest, and you can inspect synced levels on the{" "}
              <Link href="/inventory" className="text-teal font-semibold underline hover:text-ink">
                Inventory
              </Link>{" "}
              registry desk.
            </p>
          </div>
          <ArrowRight className="size-4 text-teal shrink-0 hidden sm:inline" />
        </div>
      )}
    </div>
  );
}
