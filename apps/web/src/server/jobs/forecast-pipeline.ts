import { UserRole } from "@prisma/client";
import { appRouter } from "@/server/api/root";
import { createCallerFactory } from "@/server/api/trpc";
import { db } from "@/server/db";

const createCaller = createCallerFactory(appRouter);

function createSystemContext(organizationId: string) {
  return {
    db,
    userId: "system" as string,
    orgId: null as string | null,
    organizationId,
    userRole: UserRole.OWNER,
  };
}

export async function runDemandHistoryBuildJob(input: {
  organizationId: string;
  fromDate?: Date;
  toDate?: Date;
}) {
  const caller = createCaller(createSystemContext(input.organizationId));
  await caller.demand.buildDemandHistory({
    fromDate: input.fromDate?.toISOString(),
    toDate: input.toDate?.toISOString(),
  });
}

export async function runForecastGenerationJob(input: {
  organizationId: string;
  skuIds?: string[];
  minHistoryDays?: number;
}) {
  const caller = createCaller(createSystemContext(input.organizationId));
  await caller.forecast.generate({
    skuIds: input.skuIds,
    minHistoryDays: input.minHistoryDays,
  });
}

