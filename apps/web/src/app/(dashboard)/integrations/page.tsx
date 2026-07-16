import { createServerCaller } from "@/lib/server-caller";
import IntegrationsClient from "./_components/integrations-client";

export default async function IntegrationsPage() {
  const caller = await createServerCaller();
  const initialData = await caller.integration.list();

  return <IntegrationsClient initialData={initialData} />;
}
