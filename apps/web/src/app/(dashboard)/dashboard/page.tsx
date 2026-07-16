import { PageHeader } from "@/components/layout/page-header";
import { auth } from "@clerk/nextjs/server";
import { syncUserToDatabase } from "@/server/auth/sync-user";

export default async function DashboardPage() {
  const { userId } = await auth();
  const synced = await syncUserToDatabase();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Operational intelligence and supply chain health."
      />

      <div className="sw-panel p-8 bg-surface space-y-6">
        <div className="flex items-center gap-3">
          <span className="mono-label">Manifest Token</span>
          <span className="font-mono text-[10px] font-bold text-teal bg-teal-soft border border-teal/20 px-2 py-0.5 rounded">
            AUTHORIZED
          </span>
        </div>

        <div className="space-y-4 max-w-xl">
          <div className="flex flex-col gap-1 border-b border-line pb-4">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-soft">User Signature</span>
            <span className="text-sm font-mono text-ink font-semibold">{userId ?? "unknown"}</span>
          </div>

          <div className="flex flex-col gap-1 border-b border-line pb-4">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-soft">Authorized Organization</span>
            <span className="text-sm font-mono text-ink font-semibold">{synced?.organizationId ?? "No Organization"}</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-soft">Operator Role</span>
            <span className="text-sm font-mono text-ink font-semibold">{synced?.role ?? "Guest"}</span>
          </div>
        </div>

        <div className="pt-4 border-t border-line text-xs text-sw-slate">
          Welcome to the control desk. Use the navigation links to inspect Inventory, Catalog, Purchase Orders, and Forecast Recommendations.
        </div>
      </div>
    </div>
  );
}
