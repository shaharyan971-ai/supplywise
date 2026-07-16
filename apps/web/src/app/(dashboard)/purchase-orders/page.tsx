import { createServerCaller } from "@/lib/server-caller";
import PurchaseOrdersClient from "./_components/purchase-orders-client";

export default async function PurchaseOrdersPage() {
  const caller = await createServerCaller();
  const initialData = await caller.purchaseOrder.list({});

  return <PurchaseOrdersClient initialData={initialData} />;
}
