"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function CatalogNewPage() {
  const router = useRouter();
  const [internalSKU, setInternalSKU] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [fyndSku, setFyndSku] = useState("");

  const createMutation = trpc.sku.create.useMutation({
    onSuccess: () => {
      router.push("/catalog");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!internalSKU.trim() || !name.trim()) {
      return;
    }
    createMutation.mutate({
      internalSKU: internalSKU.trim(),
      name: name.trim(),
      category: category.trim() || undefined,
      brand: brand.trim() || undefined,
      costPrice: Number(costPrice || "0"),
      sellingPrice: Number(sellingPrice || "0"),
      leadTimeDays: 30,
      sourceMapping: fyndSku.trim() ? { fynd: fyndSku.trim() } : undefined,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Add SKU</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create a master SKU and optionally map it to a Fynd SKU.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/catalog">Back to Catalog</Link>
        </Button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="max-w-xl space-y-4 rounded-lg border bg-card p-4"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Internal SKU
          </label>
          <input
            type="text"
            value={internalSKU}
            onChange={(e) => setInternalSKU(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            placeholder="e.g. PROD-001"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            placeholder="Product name"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Category
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              placeholder="Optional"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Brand
            </label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              placeholder="Optional"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Cost Price
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              placeholder="0.00"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              Selling Price
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              placeholder="0.00"
            />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            Fynd SKU (optional)
          </label>
          <input
            type="text"
            value={fyndSku}
            onChange={(e) => setFyndSku(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            placeholder="Exact Fynd SKU to map"
          />
        </div>
        {createMutation.isError && (
          <p className="text-sm text-destructive">
            {createMutation.error.message}
          </p>
        )}
        <div className="flex items-center gap-2 pt-2">
          <Button
            type="submit"
            disabled={
              createMutation.isPending ||
              !internalSKU.trim() ||
              !name.trim()
            }
          >
            {createMutation.isPending ? "Saving…" : "Save SKU"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/catalog")}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

