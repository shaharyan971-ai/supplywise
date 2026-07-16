import { createServerCaller } from "@/lib/server-caller";
import CatalogClient from "./_components/catalog-client";

export default async function CatalogPage() {
  const caller = await createServerCaller();
  const initialData = await caller.sku.list({});

  return <CatalogClient initialData={initialData} />;
}
