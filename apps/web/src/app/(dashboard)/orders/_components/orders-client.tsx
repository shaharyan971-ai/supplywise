"use client";

import React, { useState } from "react";
import Link from "next/link";

interface ShippingAddress {
  name?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/badges/status-badge";
import { TableSkeleton } from "@/components/skeletons/table-skeleton";
import { formatCurrency } from "utils/client";
import { IntegrationSource, OrderStatus } from "@prisma/client";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { Search, SlidersHorizontal, Settings, Eye, EyeOff } from "lucide-react";

type OrderListOutput = inferRouterOutputs<AppRouter>["order"]["list"];

const SOURCE_LABELS: Record<IntegrationSource, string> = {
  [IntegrationSource.FYND_OMS]: "Fynd OMS",
  [IntegrationSource.AMAZON_SELLER]: "Amazon SellerCentral",
  [IntegrationSource.AMAZON_VENDOR]: "Amazon VendorCentral",
  [IntegrationSource.SHOPIFY]: "Shopify",
  [IntegrationSource.WOOCOMMERCE]: "WooCommerce",
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  [OrderStatus.CREATED]: "Created",
  [OrderStatus.CONFIRMED]: "Confirmed",
  [OrderStatus.PROCESSING]: "Processing",
  [OrderStatus.SHIPPED]: "Shipped",
  [OrderStatus.DELIVERED]: "Delivered",
  [OrderStatus.CANCELLED]: "Cancelled",
  [OrderStatus.RETURNED]: "Returned",
};

interface OrdersClientProps {
  initialData: OrderListOutput;
}

export default function OrdersClient({ initialData }: OrdersClientProps) {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const hasFilters = !!(statusFilter || sourceFilter || dateFrom || dateTo || search.trim());

  const filters = {
    ...(statusFilter && { orderStatus: statusFilter as OrderStatus }),
    ...(sourceFilter && { source: sourceFilter as IntegrationSource }),
    ...(dateFrom && { dateFrom }),
    ...(dateTo && { dateTo }),
    ...(search.trim() && { search: search.trim() }),
    limit: 50,
    offset: 0,
  };

  const { data, isLoading } = trpc.order.list.useQuery(filters, {
    ...(!hasFilters && { initialData }),
  });
  const { data: orderDetail, isLoading: detailLoading } =
    trpc.order.getById.useQuery(
      { id: expandedId! },
      { enabled: !!expandedId }
    );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Orders"
        subtitle="View and manage sales orders synced from Fynd and other integration channels."
        actions={
          <Button asChild variant="outline" className="h-10">
            <Link href="/integrations">
              <Settings className="mr-1.5 size-4 text-slate-soft" />
              Manage Integrations
            </Link>
          </Button>
        }
      />

      {/* Filters Panel */}
      <div className="sw-panel p-6 bg-surface space-y-4">
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-slate-soft" />
            <span className="mono-label">Filter Criteria</span>
          </div>
          <span className="font-mono text-[10px] text-slate-soft uppercase tracking-wider">
            Live Query
          </span>
        </div>
        <div className="flex flex-wrap gap-4 items-center">
          {/* Search */}
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-soft" />
            <Input
              type="text"
              placeholder="Search order # or email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-10 border-line bg-surface text-ink placeholder:text-slate-soft rounded-lg focus-visible:ring-accent-orange"
            />
          </div>

          {/* Status Select */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent-orange focus:ring-1 focus:ring-accent-orange transition-all"
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          {/* Source Select */}
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent-orange focus:ring-1 focus:ring-accent-orange transition-all"
          >
            <option value="">All sources</option>
            {Object.entries(SOURCE_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>

          {/* Date From */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-sw-slate uppercase tracking-wider font-mono">From</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-10 border-line bg-surface text-ink text-xs focus-visible:ring-accent-orange"
            />
          </div>

          {/* Date To */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-sw-slate uppercase tracking-wider font-mono">To</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-10 border-line bg-surface text-ink text-xs focus-visible:ring-accent-orange"
            />
          </div>
        </div>
      </div>

      {/* Orders Manifest Directory */}
      <div className="space-y-4">
        {/* Manifest header bar */}
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="mono-label">Active Orders Registry</span>
            <span className="font-mono text-xs font-bold text-sw-slate bg-paper border border-line px-2.5 py-0.5 rounded-full">
              {total}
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
            <EmptyState
              variant={hasFilters ? "no-results" : "no-data"}
              entityName="Orders"
              onAction={hasFilters ? undefined : () => {}}
              actionLabel="Sync Orders"
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-paper border-b border-line">
                  <TableRow>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Order #</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Date</TableHead>
                    <th className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink w-32">Status</th>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Source</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4">Customer</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Total</TableHead>
                    <TableHead className="font-mono text-xs font-bold text-ink py-4 text-right">Items</TableHead>
                    <TableHead className="w-20"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((order) => (
                    <React.Fragment key={order.id}>
                      <TableRow
                        className="cursor-pointer hover:bg-paper/30 transition-colors"
                        onClick={() =>
                          setExpandedId(expandedId === order.id ? null : order.id)
                        }
                      >
                        <TableCell className="font-mono text-xs text-ink font-semibold">
                          {order.orderNumber}
                        </TableCell>
                        <TableCell className="text-sw-slate">
                          {new Date(order.orderDate).toLocaleDateString()}
                        </TableCell>
                        <td className="px-4 py-3 text-center">
                          <StatusBadge value={STATUS_LABELS[order.orderStatus]} />
                        </td>
                        <TableCell className="text-sw-slate">
                          {SOURCE_LABELS[order.source]}
                        </TableCell>
                        <TableCell className="text-sw-slate max-w-[200px] truncate">
                          {order.customerEmail ?? order.customerName ?? "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-ink">
                          {formatCurrency(Number(order.totalAmount))}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-sw-slate">
                          {order.items.length}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 text-xs font-medium"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId(expandedId === order.id ? null : order.id);
                            }}
                          >
                            {expandedId === order.id ? (
                              <>
                                <EyeOff className="mr-1 size-3.5 text-slate-soft" />
                                Hide
                              </>
                            ) : (
                              <>
                                <Eye className="mr-1 size-3.5 text-slate-soft" />
                                View
                              </>
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {expandedId === order.id && (
                        <TableRow className="bg-paper/40 hover:bg-paper/40">
                          <TableCell colSpan={8} className="px-6 py-6 border-y border-line">
                            {detailLoading ? (
                              <TableSkeleton columns={5} rows={2} />
                            ) : orderDetail?.id === order.id ? (
                              <div className="space-y-6">
                                <div className="grid gap-6 text-sm sm:grid-cols-2">
                                  {/* Left details */}
                                  <div className="space-y-3 p-4 bg-surface rounded-lg border border-line">
                                    <div className="flex justify-between items-center py-1.5 border-b border-dashed border-line">
                                      <span className="text-xs font-mono text-slate-soft uppercase">Order Reference</span>
                                      <span className="font-mono text-xs font-semibold text-ink">{orderDetail.externalOrderId}</span>
                                    </div>
                                    {orderDetail.awbNumber && (
                                      <div className="flex justify-between items-center py-1.5 border-b border-dashed border-line">
                                        <span className="text-xs font-mono text-slate-soft uppercase">AWB Manifest</span>
                                        <span className="font-mono text-xs font-semibold text-ink">{orderDetail.awbNumber}</span>
                                      </div>
                                    )}
                                    <div className="flex justify-between items-center py-1.5">
                                      <span className="text-xs font-mono text-slate-soft uppercase">Customer Email</span>
                                      <span className="text-xs font-medium text-ink">{orderDetail.customerEmail ?? "—"}</span>
                                    </div>
                                  </div>

                                  {/* Right details */}
                                  <div className="p-4 bg-surface rounded-lg border border-line space-y-2">
                                    <span className="text-[10px] font-mono font-bold tracking-wider text-slate-soft uppercase block mb-1">
                                      Shipping Address
                                    </span>
                                    {orderDetail.shippingAddress ? (
                                      (() => {
                                        const addr = orderDetail.shippingAddress as ShippingAddress;
                                        return (
                                          <p className="text-xs text-ink leading-relaxed font-medium">
                                            {addr.name && (
                                              <span className="block font-semibold">{addr.name}</span>
                                            )}
                                            {[addr.address1, addr.address2, addr.city, addr.state, addr.postalCode, addr.country].filter(Boolean).join(", ")}
                                          </p>
                                        );
                                      })()
                                    ) : (
                                      <p className="text-xs text-slate-soft font-mono">No shipping address recorded</p>
                                    )}
                                  </div>
                                </div>

                                {/* Items table */}
                                <div className="space-y-2.5">
                                  <span className="text-xs font-mono font-bold text-slate-soft uppercase tracking-wider block">
                                    Line Items Manifest
                                  </span>
                                  <div className="bg-surface rounded-lg border border-line overflow-hidden">
                                    <Table>
                                      <TableHeader className="bg-paper border-b border-line">
                                        <TableRow>
                                          <TableHead className="font-mono text-xs font-bold text-ink py-2.5">SKU</TableHead>
                                          <TableHead className="font-mono text-xs font-bold text-ink py-2.5">Product</TableHead>
                                          <TableHead className="font-mono text-xs font-bold text-ink py-2.5 text-right w-20">Qty</TableHead>
                                          <TableHead className="font-mono text-xs font-bold text-ink py-2.5 text-right w-24">Unit Price</TableHead>
                                          <TableHead className="font-mono text-xs font-bold text-ink py-2.5 text-right w-28">Total Price</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody className="divide-y divide-line">
                                        {orderDetail.items.map((item) => (
                                          <TableRow key={item.id} className="hover:bg-paper/20">
                                            <TableCell className="font-mono text-xs font-semibold text-ink py-2.5">
                                              {item.sku.internalSKU}
                                            </TableCell>
                                            <TableCell className="text-ink text-xs font-medium py-2.5 whitespace-normal max-w-[250px]">
                                              {item.sku.name}
                                            </TableCell>
                                            <TableCell className="text-right font-mono text-xs text-sw-slate py-2.5">
                                              {item.quantity}
                                            </TableCell>
                                            <TableCell className="text-right font-mono text-xs text-sw-slate py-2.5">
                                              {formatCurrency(Number(item.unitPrice))}
                                            </TableCell>
                                            <TableCell className="text-right font-mono text-xs font-bold text-ink py-2.5">
                                              {formatCurrency(Number(item.totalPrice))}
                                            </TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>
                                </div>
                              </div>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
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
