import type { InngestFunction } from "inngest";
import { inngest } from "./client";
import {
  runFyndInventorySyncJob,
  runFyndOrderSyncJob,
} from "@/server/jobs/fynd-sync";
import { db } from "@/server/db";
import { runDemandHistoryBuildJob, runForecastGenerationJob } from "@/server/jobs/forecast-pipeline";
import { runForecastBacktestJob } from "@/server/jobs/forecast-backtest";

const inngestFunctionsInternal = [
  inngest.createFunction(
    {
      id: "sync-fynd-orders",
      name: "Sync Fynd orders",
      triggers: { cron: "*/15 * * * *" },
    },
    async () => {
      await runFyndOrderSyncJob();
      return { ok: true };
    }
  ),
  inngest.createFunction(
    {
      id: "sync-fynd-inventory",
      name: "Sync Fynd inventory",
      triggers: { cron: "*/15 * * * *" },
    },
    async () => {
      await runFyndInventorySyncJob();
      return { ok: true };
    }
  ),
  inngest.createFunction(
    {
      id: "build-demand-history-recent",
      name: "Build demand history (recent)",
      triggers: { cron: "15 * * * *" },
    },
    async () => {
      const toDate = new Date();
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - 14);

      const orgs = await db.organization.findMany({ select: { id: true } });
      for (const org of orgs) {
        await runDemandHistoryBuildJob({ organizationId: org.id, fromDate, toDate });
      }
      return { organizationsProcessed: orgs.length };
    }
  ),
  inngest.createFunction(
    {
      id: "build-demand-history-nightly",
      name: "Build demand history (nightly)",
      triggers: { cron: "10 2 * * *" },
    },
    async () => {
      const toDate = new Date();
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - 90);

      const orgs = await db.organization.findMany({ select: { id: true } });
      for (const org of orgs) {
        await runDemandHistoryBuildJob({ organizationId: org.id, fromDate, toDate });
      }
      return { organizationsProcessed: orgs.length };
    }
  ),
  inngest.createFunction(
    {
      id: "generate-forecasts-nightly",
      name: "Generate forecasts (nightly)",
      triggers: { cron: "40 2 * * *" },
    },
    async () => {
      const orgs = await db.organization.findMany({ select: { id: true } });
      for (const org of orgs) {
        await runForecastGenerationJob({ organizationId: org.id, minHistoryDays: 7 });
      }
      return { organizationsProcessed: orgs.length };
    }
  ),
  inngest.createFunction(
    {
      id: "backtest-forecasts-nightly",
      name: "Backtest forecasts (nightly)",
      triggers: { cron: "20 3 * * *" },
    },
    async () => {
      const orgs = await db.organization.findMany({ select: { id: true } });
      let updated = 0;
      for (const org of orgs) {
        const res = await runForecastBacktestJob({
          organizationId: org.id,
          lookbackDays: 90,
        });
        updated += res.updated;
      }
      return { organizationsProcessed: orgs.length, updated };
    }
  ),
];

export const inngestFunctions: InngestFunction.Any[] =
  inngestFunctionsInternal as InngestFunction.Any[];
