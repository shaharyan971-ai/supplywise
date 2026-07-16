import { appRouter } from "@/server/api/root";
import { createCallerFactory } from "@/server/api/trpc";
import { db } from "@/server/db";
import {
  IntegrationSource,
  IntegrationStatus,
  SyncStatus,
  UserRole,
} from "@prisma/client";

const createCaller = createCallerFactory(appRouter);

/**
 * Schedules are configured at the job runner / infra layer.
 * These helpers define the logic that should run when a sync job executes.
 * Uses a system context with placeholder userId for protected procedures.
 */
function createSystemContext(organizationId: string) {
  return {
    db,
    userId: "system" as string,
    orgId: null as string | null,
    organizationId,
    userRole: UserRole.OWNER,
  };
}

export async function runFyndOrderSyncJob() {
  const integrations = await db.integration.findMany({
    where: {
      source: IntegrationSource.FYND_OMS,
      status: IntegrationStatus.ACTIVE,
    },
  });

  for (const integration of integrations) {
    const caller = createCaller(createSystemContext(integration.organizationId));
    try {
      const fourteenDaysAgo = new Date();
      fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

      const result = await caller.integration.fynd.syncOrders({
        dateRange: {
          from: fourteenDaysAgo.toISOString(),
        },
      });

      await db.integration.update({
        where: { id: integration.id },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus:
            result.failed && result.failed > 0
              ? SyncStatus.PARTIAL_SUCCESS
              : SyncStatus.SUCCESS,
          lastSyncError: null,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown Fynd order sync error";
      await db.integration.update({
        where: { id: integration.id },
        data: {
          status: IntegrationStatus.ERROR,
          lastSyncAt: new Date(),
          lastSyncStatus: SyncStatus.FAILED,
          lastSyncError: message,
        },
      });
    }
  }
}

export async function runFyndInventorySyncJob() {
  const integrations = await db.integration.findMany({
    where: {
      source: IntegrationSource.FYND_OMS,
      status: IntegrationStatus.ACTIVE,
    },
  });

  for (const integration of integrations) {
    const caller = createCaller(createSystemContext(integration.organizationId));
    try {
      const result = await caller.integration.fynd.syncInventory({});

      await db.integration.update({
        where: { id: integration.id },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus:
            result.failed && result.failed > 0
              ? SyncStatus.PARTIAL_SUCCESS
              : SyncStatus.SUCCESS,
          lastSyncError: null,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown Fynd inventory sync error";
      await db.integration.update({
        where: { id: integration.id },
        data: {
          status: IntegrationStatus.ERROR,
          lastSyncAt: new Date(),
          lastSyncStatus: SyncStatus.FAILED,
          lastSyncError: message,
        },
      });
    }
  }
}

