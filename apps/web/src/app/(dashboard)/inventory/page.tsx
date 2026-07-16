import { createServerCaller } from "@/lib/server-caller";
import InventoryClient from "./_components/inventory-client";

export default async function InventoryPage() {
  const caller = await createServerCaller();
  const [initialData, initialWarehouses] = await Promise.all([
    caller.inventory.list({}),
    caller.inventory.warehouses(),
  ]);

  return (
    <InventoryClient
      initialData={initialData}
      initialWarehouses={initialWarehouses}
    />
  );
}
