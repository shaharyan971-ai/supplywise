"use client";

import { Button } from "@/components/ui/button";
import { Mail, Phone, MapPin, Edit3, Trash2 } from "lucide-react";

interface Vendor {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  isActive: boolean;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface VendorCardProps {
  vendor: Vendor;
  onEdit: (vendor: Vendor) => void;
  onDelete: (id: string, name: string) => void;
}

// Deterministic mock category based on the vendor id
function getMockCategory(id: string) {
  const categories = ["Logistics", "Packaging", "Raw Materials", "Electronics", "Finished Goods", "Hardware"];
  const charSum = id.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return categories[charSum % categories.length];
}

export function VendorCard({ vendor, onEdit, onDelete }: VendorCardProps) {
  const vendorCode = `VND-${vendor.id.slice(-4).toUpperCase()}`;
  const category = getMockCategory(vendor.id);

  return (
    <div className="card-notch group relative border border-line bg-surface rounded-xl p-6 shadow-sw transition-all duration-200 hover:-translate-y-1 hover:shadow-sw-hover hover:border-accent-orange flex flex-col justify-between h-[240px] animate-fade-in">
      {/* Tear Line visual separator at top */}
      <div className="absolute top-0 left-6 right-6 h-[1px] border-t border-dashed border-line pointer-events-none" />

      {/* Top section: Name and Code */}
      <div className="space-y-2.5 mt-2">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-base font-display font-semibold text-ink line-clamp-2">
            {vendor.name}
          </h4>
          <span className="font-mono text-[10px] tracking-wider text-slate-soft bg-paper border border-line px-2 py-0.5 rounded">
            {vendorCode}
          </span>
        </div>

        {/* Contact details */}
        <div className="space-y-1.5 text-xs text-sw-slate">
          <div className="flex items-center gap-2">
            <Mail className="size-3.5 text-slate-soft" />
            <span className="truncate">{vendor.contactEmail || "—"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="size-3.5 text-slate-soft" />
            <span>{vendor.contactPhone || "—"}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="size-3.5 text-slate-soft" />
            <span className="truncate">{vendor.address || "—"}</span>
          </div>
        </div>
      </div>

      {/* Bottom section: Category, Status, Actions */}
      <div className="flex items-center justify-between mt-4 border-t border-line pt-4">
        <div className="flex items-center gap-2">
          <span className="pill-category">{category}</span>
          <span className={vendor.isActive ? "pill-active" : "pill-inactive"}>
            {vendor.isActive ? "ACTIVE" : "INACTIVE"}
          </span>
        </div>

        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <Button
            size="icon"
            variant="ghost"
            className="size-8 text-sw-slate hover:text-accent-orange"
            onClick={() => onEdit(vendor)}
            title="Edit Vendor"
          >
            <Edit3 className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-8 text-sw-slate hover:text-destructive"
            onClick={() => onDelete(vendor.id, vendor.name)}
            title="Delete Vendor"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
