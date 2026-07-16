"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleSwitch } from "@/components/ui/toggle-switch";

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

interface AddVendorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: Vendor | null;
  onSave: (data: {
    name: string;
    contactEmail: string;
    contactPhone: string;
    address: string;
    isActive: boolean;
  }) => void;
  isPending: boolean;
}

export function AddVendorDrawer({
  isOpen,
  onClose,
  vendor,
  onSave,
  isPending,
}: AddVendorDrawerProps) {
  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [category, setCategory] = useState("Logistics");
  const [address, setAddress] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Sync state with editing vendor
  useEffect(() => {
    if (vendor) {
      setName(vendor.name);
      setContactPerson(""); // UI-only mock
      setContactEmail(vendor.contactEmail ?? "");
      setContactPhone(vendor.contactPhone ?? "");
      setAddress(vendor.address ?? "");
      setIsActive(vendor.isActive);
    } else {
      setName("");
      setContactPerson("");
      setContactEmail("");
      setContactPhone("");
      setAddress("");
      setIsActive(true);
    }
  }, [vendor, isOpen]);

  // Handle ESC key close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Auto-generate code preview
  const generatedCode = name
    ? `VND-${(vendor?.id || name).slice(-4).toUpperCase()}`
    : "VND-XXXX";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      address: address.trim(),
      isActive,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop with blur */}
      <div
        className="absolute inset-0 bg-ink/30 backdrop-blur-sm transition-opacity duration-300 animate-fade-in"
        onClick={onClose}
      />

      {/* Drawer Container */}
      <div className="relative w-full max-w-[420px] h-full bg-surface border-l border-line shadow-sw-lg flex flex-col justify-between animate-slide-in-right z-10">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-line bg-paper">
          <div>
            <h3 className="text-lg font-display font-semibold text-ink">
              {vendor ? "Edit Vendor" : "New Vendor"}
            </h3>
            <p className="text-xs text-sw-slate mt-0.5">
              {vendor ? "Update supplier manifest files." : "Register a new supply chain partner."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-soft hover:text-ink hover:bg-paper transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-orange"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Form Content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {/* Vendor Code Preview (Static manifest element) */}
          <div className="p-4 rounded-lg bg-paper border border-line flex justify-between items-center">
            <span className="text-xs font-mono uppercase tracking-wider text-sw-slate">
              Manifest Code
            </span>
            <span className="font-mono text-xs font-bold text-ink bg-surface border border-line px-2.5 py-1 rounded">
              {generatedCode}
            </span>
          </div>

          {/* Vendor Name */}
          <div className="floating-label-group">
            <input
              type="text"
              id="vendor-name"
              placeholder=" "
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-line rounded-lg px-3 py-2 bg-surface text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all"
              required
            />
            <label htmlFor="vendor-name">Vendor Name *</label>
          </div>

          {/* Contact Person (UI Mock) */}
          <div className="floating-label-group">
            <input
              type="text"
              id="vendor-person"
              placeholder=" "
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full border border-line rounded-lg px-3 py-2 bg-surface text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all"
            />
            <label htmlFor="vendor-person">Contact Person (Primary)</label>
          </div>

          {/* Contact Email */}
          <div className="floating-label-group">
            <input
              type="email"
              id="vendor-email"
              placeholder=" "
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full border border-line rounded-lg px-3 py-2 bg-surface text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all"
            />
            <label htmlFor="vendor-email">Email Address</label>
          </div>

          {/* Contact Phone */}
          <div className="floating-label-group">
            <input
              type="text"
              id="vendor-phone"
              placeholder=" "
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full border border-line rounded-lg px-3 py-2 bg-surface text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all"
            />
            <label htmlFor="vendor-phone">Phone Number</label>
          </div>

          {/* Category Select (UI Mock) */}
          <div className="floating-label-group">
            <select
              id="vendor-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              data-empty={category === "" ? "true" : "false"}
              className="w-full border border-line rounded-lg px-3 py-2 bg-surface text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all appearance-none"
            >
              <option value="Logistics">Logistics</option>
              <option value="Packaging">Packaging</option>
              <option value="Raw Materials">Raw Materials</option>
              <option value="Electronics">Electronics</option>
              <option value="Finished Goods">Finished Goods</option>
              <option value="Hardware">Hardware</option>
            </select>
            <label htmlFor="vendor-category">Material Category</label>
          </div>

          {/* Address */}
          <div className="floating-label-group">
            <textarea
              id="vendor-address"
              placeholder=" "
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full border border-line rounded-lg px-3 py-2 bg-surface text-ink focus:border-accent-orange focus:ring-1 focus:ring-accent-orange outline-none transition-all min-h-[80px]"
            />
            <label htmlFor="vendor-address">Warehouse Address</label>
          </div>

          {/* Status Switch */}
          <div className="flex items-center justify-between border border-line rounded-lg p-4 bg-paper/50">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-ink block">Active Partner</span>
              <span className="text-[11px] text-sw-slate block">
                Partner will be queryable on purchase orders.
              </span>
            </div>
            <ToggleSwitch
              id="vendor-active"
              checked={isActive}
              onChange={setIsActive}
              label="Active Status"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-5 border-t border-line bg-paper flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isPending || !name.trim()}
          >
            {isPending
              ? "Saving..."
              : vendor
              ? "Update Vendor"
              : "Register Vendor"}
          </Button>
        </div>
      </div>
    </div>
  );
}
