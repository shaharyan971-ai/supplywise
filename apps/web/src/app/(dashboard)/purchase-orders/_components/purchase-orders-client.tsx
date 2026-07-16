"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableSkeleton } from "@/components/skeletons/table-skeleton";
import { StatusBadge } from "@/components/badges/status-badge";
import { formatCurrency } from "utils/client";
import { POStatus } from "@prisma/client";
import { FileDown, Plus, Filter } from "lucide-react";

import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";

type POListOutput = inferRouterOutputs<AppRouter>["purchaseOrder"]["list"];

interface PurchaseOrdersClientProps {
  initialData: POListOutput;
}

export default function PurchaseOrdersClient({
  initialData,
}: PurchaseOrdersClientProps) {
  const [statusFilter, setStatusFilter] = useState<POStatus | "">("");

  const hasFilters = !!statusFilter;

  const { data, isLoading } = trpc.purchaseOrder.list.useQuery(
    {
      ...(statusFilter ? { status: statusFilter } : {}),
      limit: 50,
    },
    {
      ...(hasFilters ? {} : { initialData }),
    },
  );

  const items = data?.items ?? [];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Purchase Orders"
        subtitle="Create and manage purchase orders from reorder recommendations."
        actions={
          <Button asChild className="h-10">
            <Link href="/forecasts">
              <Plus className="mr-1.5 size-4" />
              Create from Forecasts
            </Link>
          </Button>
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
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-soft" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter((e.target.value || "") as POStatus | "")}
              className="h-10 pl-9 pr-8 rounded-lg border border-line bg-surface text-sm text-ink outline-none focus:border-accent-orange focus:ring-1 focus:ring-accent-orange transition-all appearance-none min-w-[200px]"
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="RECEIVED">Received</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Purchase Orders Table */}
      <div className="space-y-4">
        {/* Manifest header bar */}
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="mono-label">Purchase Manifest Directory</span>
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
            <TableSkeleton columns={8} rows={5} />
          ) : !items.length ? (
            <div className="p-12 text-center text-sm text-sw-slate">
              No purchase orders found. Go to{" "}
              <Link href="/forecasts" className="text-accent-orange underline font-semibold">
                Forecasts
              </Link>{" "}
              to generate orders.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-paper border-b border-line">
                  <TableRow>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">PO ID</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Vendor</TableHead>
                    <th className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink w-32">Status</th>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Order Date</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Expected</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Items</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Total</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((po) => {
                    const total = po.items.reduce(
                      (sum, i) => sum + Number(i.totalPrice),
                      0
                    );
                    return (
                      <TableRow key={po.id} className="hover:bg-paper/30 transition-colors">
                        <TableCell className="font-mono text-xs text-ink font-semibold">
                          {po.id.slice(-8).toUpperCase()}
                        </TableCell>
                        <TableCell className="text-ink font-medium">{po.vendor.name}</TableCell>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge value={po.status} />
                        </td>
                        <TableCell className="text-sw-slate">
                          {new Date(po.orderDate).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-sw-slate">
                          {po.expectedDate
                            ? new Date(po.expectedDate).toLocaleDateString()
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-sw-slate">
                          {po.items.length} line(s)
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-ink">
                          {formatCurrency(total)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            asChild
                            className="h-8 text-xs px-3"
                          >
                            <a
                              href={`/api/purchase-orders/${po.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <FileDown className="mr-1.5 size-3.5 text-slate-soft" />
                              PDF
                            </a>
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
