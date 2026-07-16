import { createServerCaller } from "@/lib/server-caller";
import OrdersClient from "./_components/orders-client";

export default async function OrdersPage() {
  const caller = await createServerCaller();
  const initialData = await caller.order.list({});

  return <OrdersClient initialData={initialData} />;
}
