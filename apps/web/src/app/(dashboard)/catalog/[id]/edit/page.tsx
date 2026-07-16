"use client";

import { useRouter, useParams } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function CatalogEditPage() {
  const router = useRouter();
  const params = useParams();
  const id =
    typeof params.id === "string"
      ? params.id
      : Array.isArray(params.id)
        ? (params.id[0] ?? "")
        : "";

  const { data, isLoading } = trpc.sku.getById.useQuery(
    { id },
    { enabled: Boolean(id) }
  );

  const updateMutation = trpc.sku.update.useMutation({
    onSuccess: () => {
      router.push("/catalog");
    },
  });

  const [internalSKU, setInternalSKU] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [fyndSku, setFyndSku] = useState("");

  useEffect(() => {
    if (data) {
      setInternalSKU(data.internalSKU);
      setName(data.name);
      setCategory(data.category ?? "");
      setBrand(data.brand ?? "");
      setCostPrice(data.costPrice?.toString() ?? "");
      setSellingPrice(data.sellingPrice?.toString() ?? "");
      const mapping = (data.sourceMapping ??
        {}) as Record<string, unknown>;
      setFyndSku(
        typeof mapping.fynd === "string" ? mapping.fynd : ""
      );
    }
  }, [data]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !internalSKU.trim() || !name.trim()) {
      return;
    }
    const sourceMapping: Record<string, string> = {};
    if (fyndSku.trim()) {
      sourceMapping.fynd = fyndSku.trim();
    }
    updateMutation.mutate({
      id,
      internalSKU: internalSKU.trim(),
      name: name.trim(),
      category: category.trim() || undefined,
      brand: brand.trim() || undefined,
      costPrice: costPrice ? Number(costPrice) : undefined,
      sellingPrice: sellingPrice ? Number(sellingPrice) : undefined,
      sourceMapping: Object.keys(sourceMapping).length > 0 ? sourceMapping : undefined,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Edit SKU</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Update master SKU details and Fynd mapping.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/catalog">Back to Catalog</Link>
        </Button>
      </div>

      {isLoading || !data ? (
        <div className="rounded-lg border bg-card p-4">
          <p className="text-sm text-muted-foreground">Loading SKU…</p>
        </div>
      ) : (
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
            />
          </div>
          {updateMutation.isError && (
            <p className="text-sm text-destructive">
              {updateMutation.error.message}
            </p>
          )}
          <div className="flex items-center gap-2 pt-2">
            <Button
              type="submit"
              disabled={
                updateMutation.isPending ||
                !internalSKU.trim() ||
                !name.trim()
              }
            >
              {updateMutation.isPending ? "Saving…" : "Save changes"}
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
      )}
    </div>
  );
}

