import { db } from "@/server/db";

export async function runForecastBacktestJob(input: {
  organizationId: string;
  lookbackDays?: number;
}): Promise<{ updated: number }> {
  const { organizationId } = input;
  const lookbackDays = input.lookbackDays ?? 90;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - lookbackDays);

  const forecasts = await db.forecast.findMany({
    where: {
      organizationId,
      forecastDate: {
        gte: cutoff,
        lt: today,
      },
    },
    take: 1000,
  });

  let updated = 0;

  for (const f of forecasts) {
    const start = f.forecastDate;
    const end = new Date(start);
    end.setDate(end.getDate() + f.horizon - 1);

    const history = await db.demandHistory.findMany({
      where: {
        organizationId,
        skuId: f.skuId,
        warehouseId: f.warehouseId ?? undefined,
        date: {
          gte: start,
          lte: end,
        },
      },
      select: { salesQuantity: true },
    });

    const actual = history.reduce(
      (sum, h) => sum + h.salesQuantity,
      0
    );

    if (actual === 0 && f.predictedDemand === 0) {
      continue;
    }

    const denom = actual === 0 ? 1 : actual;
    const mape = Math.abs(actual - f.predictedDemand) / denom * 100;

    await db.forecast.update({
      where: { id: f.id },
      data: {
        actualDemand: actual,
        mape,
      },
    });
    updated++;
  }

  return { updated };
}


