import { describe, it, expect, vi, beforeEach } from "vitest";
import { runFyndOrderSyncJob } from "./fynd-sync";
import { IntegrationSource, IntegrationStatus, SyncStatus } from "@prisma/client";

// Mock DB integration lookup and update
const mockIntegrationFindMany = vi.fn();
const mockIntegrationUpdate = vi.fn();

// Mock tRPC appRouter call
const mockSyncOrders = vi.fn();
const mockCreateCaller = vi.fn().mockReturnValue({
  integration: {
    fynd: {
      syncOrders: (input: unknown) => mockSyncOrders(input),
    },
  },
});

vi.mock("@/server/db", () => ({
  db: {
    integration: {
      findMany: (...args: unknown[]) => mockIntegrationFindMany(...args),
      update: (...args: unknown[]) => mockIntegrationUpdate(...args),
    },
  },
}));

vi.mock("@/server/api/root", () => ({
  appRouter: {},
}));

vi.mock("@/server/api/trpc", () => ({
  createCallerFactory: () => () => mockCreateCaller(),
}));

describe("runFyndOrderSyncJob sliding window test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calculates exactly a 14-day sliding window and passes it to syncOrders", async () => {
    // 1. Setup mock integrations in DB
    mockIntegrationFindMany.mockResolvedValue([
      {
        id: "int-active",
        organizationId: "org-1",
        source: IntegrationSource.FYND_OMS,
        status: IntegrationStatus.ACTIVE,
      },
    ]);

    mockSyncOrders.mockResolvedValue({ processed: 5, failed: 0 });
    mockIntegrationUpdate.mockResolvedValue({});

    // 2. Run the cron sync job
    await runFyndOrderSyncJob();

    // 3. Assertions
    expect(mockIntegrationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          source: IntegrationSource.FYND_OMS,
          status: IntegrationStatus.ACTIVE,
        },
      })
    );

    expect(mockCreateCaller).toHaveBeenCalled();
    expect(mockSyncOrders).toHaveBeenCalled();

    // Verify dateRange parameter
    const callArgs = mockSyncOrders.mock.calls[0]![0];
    expect(callArgs).toBeDefined();
    expect(callArgs.dateRange).toBeDefined();
    expect(callArgs.dateRange.from).toBeDefined();

    // Verify the date from corresponds to 14 days ago
    const passedDate = new Date(callArgs.dateRange.from);
    const now = new Date();
    const diffMs = now.getTime() - passedDate.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    // Should be very close to 14 days (allow fraction of seconds due to execution time)
    expect(diffDays).toBeGreaterThan(13.99);
    expect(diffDays).toBeLessThan(14.01);

    // Verify integration record is updated with Success status
    expect(mockIntegrationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "int-active" },
        data: expect.objectContaining({
          lastSyncStatus: SyncStatus.SUCCESS,
          lastSyncError: null,
        }),
      })
    );
  });
});
