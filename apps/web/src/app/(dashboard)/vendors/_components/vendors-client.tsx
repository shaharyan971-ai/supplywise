"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { TableSkeleton } from "@/components/skeletons/table-skeleton";
import { toast } from "@/components/ui/sw-toast";
import { VendorCard } from "./vendor-card";
import { AddVendorDrawer } from "./add-vendor-drawer";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import { Search } from "lucide-react";

type VendorListOutput = inferRouterOutputs<AppRouter>["vendor"]["list"];
type Vendor = VendorListOutput["items"][number];

interface VendorsClientProps {
  initialData: VendorListOutput;
}

export default function VendorsClient({ initialData }: VendorsClientProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  const utils = trpc.useUtils();
  const queryInput = { activeOnly: !includeInactive };

  const { data, isLoading } = trpc.vendor.list.useQuery(queryInput, {
    ...(!includeInactive ? { initialData } : {}),
  });

  const createMutation = trpc.vendor.create.useMutation({
    onSuccess: () => {
      utils.vendor.list.invalidate();
      setIsDrawerOpen(false);
      toast.success("Vendor created successfully");
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const updateMutation = trpc.vendor.update.useMutation({
    onMutate: async (newData) => {
      await utils.vendor.list.cancel();
      const prev = utils.vendor.list.getData(queryInput);
      utils.vendor.list.setData(queryInput, (old) => {
        if (!old) return old;
        return {
          items: old.items.map((v) =>
            v.id === newData.id ? { ...v, ...newData } : v
          ),
        };
      });
      setIsDrawerOpen(false);
      setEditingVendor(null);
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) utils.vendor.list.setData(queryInput, context.prev);
      toast.error(_err.message);
    },
    onSuccess: () => {
      toast.success("Vendor updated successfully");
    },
    onSettled: () => utils.vendor.list.invalidate(),
  });

  const deleteMutation = trpc.vendor.delete.useMutation({
    onMutate: async ({ id }) => {
      await utils.vendor.list.cancel();
      const prev = utils.vendor.list.getData(queryInput);
      utils.vendor.list.setData(queryInput, (old) => {
        if (!old) return old;
        return { items: old.items.filter((v) => v.id !== id) };
      });
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) utils.vendor.list.setData(queryInput, context.prev);
      toast.error(_err.message);
    },
    onSuccess: () => {
      toast.success("Vendor deleted successfully");
    },
    onSettled: () => utils.vendor.list.invalidate(),
  });

  const items = data?.items ?? [];

  // Filter items in memory by search query
  const filteredItems = items.filter((v) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      v.name.toLowerCase().includes(query) ||
      (v.contactEmail || "").toLowerCase().includes(query) ||
      (v.contactPhone || "").toLowerCase().includes(query) ||
      (v.address || "").toLowerCase().includes(query)
    );
  });

  const handleSave = (formData: {
    name: string;
    contactEmail: string;
    contactPhone: string;
    address: string;
    isActive: boolean;
  }) => {
    const dataToSave = {
      name: formData.name,
      contactEmail: formData.contactEmail || undefined,
      contactPhone: formData.contactPhone || undefined,
      address: formData.address || undefined,
    };

    if (editingVendor) {
      updateMutation.mutate({
        id: editingVendor.id,
        ...dataToSave,
        isActive: formData.isActive,
      });
    } else {
      createMutation.mutate(dataToSave);
    }
  };

  const startEdit = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setIsDrawerOpen(true);
  };

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`Delete vendor "${name}"? This action cannot be undone.`)) {
      deleteMutation.mutate({ id });
    }
  };

  const handleAddClick = () => {
    setEditingVendor(null);
    setIsDrawerOpen(true);
  };

  const isMutationPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <PageHeader
        title="Vendors"
        subtitle="Manage your logistics providers and raw material partners."
        actions={
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Search Input */}
            <div className="relative min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-soft" />
              <Input
                type="text"
                placeholder="Filter manifest..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 border-line bg-surface text-ink placeholder:text-slate-soft rounded-lg focus-visible:ring-accent-orange"
              />
            </div>

            {/* Inactive Toggle */}
            <div className="flex items-center gap-2.5 bg-surface border border-line rounded-lg px-3.5 h-10">
              <ToggleSwitch
                id="show-inactive"
                checked={includeInactive}
                onChange={setIncludeInactive}
                label="Show inactive"
              />
              <span className="text-xs font-medium text-sw-slate select-none">
                Show Inactive
              </span>
            </div>

            {/* Register Partner Button */}
            <Button onClick={handleAddClick}>
              Register Partner
            </Button>
          </div>
        }
      />

      {/* Main Vendor Directory */}
      <div className="space-y-4">
        {/* Manifest header bar */}
        <div className="flex items-center justify-between bg-surface border border-line rounded-xl px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="mono-label">Supplier Directory</span>
            <span className="font-mono text-xs font-bold text-sw-slate bg-paper border border-line px-2.5 py-0.5 rounded-full">
              {filteredItems.length}
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-soft uppercase tracking-widest hidden md:inline">
            Status: Synchronized
          </span>
        </div>

        {/* Loading / Cards Grid / Empty State */}
        {isLoading ? (
          <div className="bg-surface border border-line rounded-xl p-6 shadow-sw">
            <TableSkeleton columns={3} rows={4} />
          </div>
        ) : filteredItems.length === 0 ? (
          <EmptyState
            variant={searchQuery ? "no-results" : "no-data"}
            entityName="Vendors"
            onAction={searchQuery ? undefined : handleAddClick}
            actionLabel="Register Supplier"
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((v) => (
              <VendorCard
                key={v.id}
                vendor={v}
                onEdit={startEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>

      {/* Slide-out Form Drawer */}
      <AddVendorDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setEditingVendor(null);
        }}
        vendor={editingVendor}
        onSave={handleSave}
        isPending={isMutationPending}
      />
    </div>
  );
}
