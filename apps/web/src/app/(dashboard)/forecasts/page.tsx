import { createServerCaller } from "@/lib/server-caller";
import ForecastsClient from "./_components/forecasts-client";

export default async function ForecastsPage() {
  const caller = await createServerCaller();

  const [forecasts, reorderRecs] = await Promise.all([
    caller.forecast.list({}),
    caller.forecast.reorderRecommendations({}),
  ]);

  return (
    <ForecastsClient
      initialForecasts={forecasts}
      initialReorderRecs={reorderRecs}
    />
  );
}
