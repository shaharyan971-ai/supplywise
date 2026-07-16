"use client";

import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  variant?: "no-data" | "no-results";
  entityName: string;
  onAction?: () => void;
  actionLabel?: string;
}

export function EmptyState({
  variant = "no-data",
  entityName,
  onAction,
  actionLabel,
}: EmptyStateProps) {
  const isNoData = variant === "no-data";

  return (
    <div className="flex flex-col items-center justify-center border-2 border-dashed border-line rounded-lg p-12 text-center bg-surface/40 animate-fade-in">
      {/* Animated Logistics Illustration */}
      <div className="relative w-48 h-32 mb-6 border border-line rounded-md bg-paper overflow-hidden flex items-center justify-center">
        {/* Grids / Manifest grid background */}
        <div className="absolute inset-0 opacity-[0.03] bg-[linear-gradient(to_right,#1B2A3C_1px,transparent_1px),linear-gradient(to_bottom,#1B2A3C_1px,transparent_1px)] bg-[size:16px_16px]" />

        {/* Floating Cargo Crates */}
        <div className="absolute inset-0 flex items-center justify-center">
          {/* Crate 1 */}
          <div className="absolute w-10 h-10 bg-slate-soft/10 border border-sw-slate/30 rounded left-[20%] top-[40%] flex flex-col justify-around p-1.5 animate-float-1">
            <div className="h-1 bg-sw-slate/20 rounded w-full" />
            <div className="h-1 bg-sw-slate/20 rounded w-3/4" />
            <div className="h-1 bg-sw-slate/20 rounded w-1/2" />
          </div>

          {/* Crate 2 (Center Cargo) */}
          <div className="absolute w-12 h-12 bg-slate-soft/20 border border-sw-slate/40 rounded left-[45%] top-[25%] flex flex-col justify-between p-2 animate-float-2">
            <div className="flex justify-between">
              <div className="w-1.5 h-1.5 rounded-full bg-accent-orange/30" />
              <div className="w-4 h-1 bg-sw-slate/30 rounded" />
            </div>
            <div className="space-y-1">
              <div className="h-1 bg-sw-slate/35 rounded w-full" />
              <div className="h-1 bg-sw-slate/35 rounded w-2/3" />
            </div>
          </div>

          {/* Crate 3 */}
          <div className="absolute w-8 h-8 bg-slate-soft/5 border border-sw-slate/20 rounded left-[70%] top-[45%] flex flex-col justify-center gap-1 p-1 animate-float-3">
            <div className="h-0.5 bg-sw-slate/15 rounded w-full" />
            <div className="h-0.5 bg-sw-slate/15 rounded w-4/5" />
          </div>
        </div>

        {/* Orange Laser Scan Line */}
        <div className="absolute w-full h-[2px] bg-gradient-to-r from-transparent via-accent-orange to-transparent opacity-80 animate-scan-line" />
      </div>

      {/* Copy */}
      <h3 className="text-lg font-display font-semibold text-ink">
        {isNoData ? `No ${entityName} yet` : `No matching ${entityName}`}
      </h3>
      <p className="mt-1 text-sm text-sw-slate max-w-sm mx-auto">
        {isNoData
          ? `Get started by adding your first ${entityName.toLowerCase()} to the system.`
          : `We couldn't find any ${entityName.toLowerCase()} matching your filter criteria. Try adjusting your search query.`}
      </p>

      {/* Action */}
      {onAction && (
        <div className="mt-6">
          <Button onClick={onAction}>
            {actionLabel || `Add ${entityName}`}
          </Button>
        </div>
      )}
    </div>
  );
}
