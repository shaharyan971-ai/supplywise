import { createServerCaller } from "@/lib/server-caller";
import VendorsClient from "./_components/vendors-client";

export default async function VendorsPage() {
  const caller = await createServerCaller();
  const initialData = await caller.vendor.list({ activeOnly: true });

  return <VendorsClient initialData={initialData} />;
}
