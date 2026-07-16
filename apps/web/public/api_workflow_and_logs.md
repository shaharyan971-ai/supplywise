# 🔄 Supplywise API Workflow and Logging Architecture

This document maps out the end-to-end synchronization pipeline of Supplywise. It traces how a background event starts, triggers API calls to external services (like Fynd OMS), saves log metrics with precise timestamps, and connects other modules (like Inngest, tRPC, PostgreSQL, and Clerk auth).

---

## 1. End-to-End Workflow Diagram

Below is the workflow showing the interaction between the **Background Scheduler**, the **tRPC Router**, the **API Client**, the **External Marketplace (Fynd)**, and the **PostgreSQL Database**:

```mermaid
sequenceDiagram
    autonumber
    participant Scheduler as Inngest Cron (Scheduler)
    participant JobRunner as Job Runner (fynd-sync.ts)
    participant Router as tRPC Router (integration/fynd.ts)
    participant Db as PostgreSQL (Prisma Client)
    participant ApiClient as API Client (fynd-client.ts)
    participant Marketplace as Fynd OMS API

    Note over Scheduler: Triggered every 15 minutes<br/>e.g. at 12:00:00 UTC
    Scheduler->>JobRunner: Execute runFyndOrderSyncJob()
    
    JobRunner->>Db: Find active integrations (IntegrationStatus.ACTIVE)
    Db-->>JobRunner: Returns Integration details & Credentials
    
    Note over JobRunner: Creates system context<br/>with userId = "system"
    JobRunner->>Router: Call caller.integration.fynd.syncOrders()
    
    Note over Router: Decrypts integration credentials
    Router->>Db: Create SyncLog (status: PARTIAL_SUCCESS, startedAt: NOW())
    Db-->>Router: Returns SyncLog ID
    
    Note over Router: Instantiates FyndClient
    Router->>ApiClient: request("/oms/v3/shipment")
    
    rect rgb(240, 248, 255)
        Note over ApiClient: Check Rate Limit & Resolve Token
        ApiClient->>Marketplace: HTTP GET /oms/v3/shipment (x-access-token header)
        Marketplace-->>ApiClient: Return shipment JSON + HTTP 200 OK
    end
    
    ApiClient-->>Router: Return parsed shipments list
    
    loop For each shipment / order
        Router->>Db: Find SKU by mapping
        Db-->>Router: Return SKU ID
        
        Router->>Db: db.order.upsert() (Order details + timestamps)
        Router->>Db: db.orderItem.create() / update()
        Note over Router: Increment processed / failed counters
    end
    
    Note over Router: Sync Finished!<br/>Sets completedAt: NOW()
    Router->>Db: Update SyncLog (status: SUCCESS/FAILED, recordsProcessed, errorDetails)
    Db-->>Router: Confirm log updated
    
    JobRunner-->>Scheduler: Return status ok
```

---

## 2. Step-by-Step Execution Breakdown

### Phase 1: Background Job Trigger (The Start)
*   **Trigger Component**: **Inngest** (`apps/web/src/inngest/functions.ts`)
*   **Cron Pattern**: `*/15 * * * *` (Runs every 15 minutes, e.g., at `12:00:00`, `12:15:00`, etc.).
*   **Action**: Inngest wakes up and runs `runFyndOrderSyncJob()` inside `fynd-sync.ts`.

### Phase 2: Job Initiation & Database Handshake
*   **Time Reference**: `T + 0.5s` (e.g., `12:00:00.500`)
*   **File**: `apps/web/src/server/jobs/fynd-sync.ts`
*   **How it Works**: 
    1. The job runner queries the database to find all organizations with active integrations.
    2. It creates a tRPC "system context" simulating a privileged server user (`userId: "system"`).
    3. It triggers the internal tRPC route handler `caller.integration.fynd.syncOrders`.

### Phase 3: Initializing Telemetry Logs (The First Timestamp)
*   **Time Reference**: `T + 1.2s` (e.g., `12:00:01.200`)
*   **File**: `apps/web/src/server/api/routers/integration/fynd.ts`
*   **Database Operation**: Inserts a new row into the `sync_logs` table:
    ```sql
    INSERT INTO sync_logs ("id", "integrationId", "dataType", "status", "startedAt", "recordsProcessed", "recordsFailed") 
    VALUES ('cuid_123', 'integration_id_456', 'orders', 'PARTIAL_SUCCESS', NOW(), 0, 0);
    ```
*   **Goal**: This establishes the `startedAt` timestamp so administrators can see the sync is actively running.

### Phase 4: API Client & Remote Authentication
*   **Time Reference**: `T + 2.0s` (e.g., `12:00:02.000`)
*   **File**: `packages/integrations/src/fynd-client.ts`
*   **How it Works**:
    1. **Authentication**: Resolves credentials. If tokens have expired, it sends a request to the credentials endpoints to fetch a fresh `x-access-token`.
    2. **Rate Limiting**: Consults the `InMemoryRateLimiter` (or Redis) to verify it hasn't exceeded safe RPM limits.
    3. **HTTP Fetch**: Makes a secure HTTP GET call with headers:
       * `x-access-token`: [Token Hash]
       * `Content-Type`: `application/json`
    4. **Retry Handling**: If the API returns `429 Too Many Requests` or experiences a socket timeout, the client automatically backs off exponentially and retries up to 3 times before failing.

### Phase 5: Processing Data & local Upserts
*   **Time Reference**: `T + 5.0s` to `T + 10.0s` (e.g., `12:00:05.000` to `12:00:10.000`)
*   **File**: `apps/web/src/server/api/routers/integration/fynd.ts`
*   **Business Logic**:
    1. Returns a list of orders.
    2. Iterates over each order, parsing external fields (payment type, statuses, channels).
    3. Translates external order statuses to the database schema status (e.g., `placed` ➡️ `CREATED`, `delivered` ➡️ `DELIVERED`).
    4. Resolves product references via `findSkuBySourceMapping()`. If the SKU isn't mapped, it gets logged into the `unmappedSkus` array.
    5. Saves orders and items via PostgreSQL upsert queries to prevent duplicates.

### Phase 6: Sync Completion (The Second Timestamp)
*   **Time Reference**: `T + 12.0s` (e.g., `12:00:12.000`)
*   **Database Operation**: Updates the initial `SyncLog` record:
    ```sql
    UPDATE sync_logs 
    SET 
      "status" = 'SUCCESS', -- or PARTIAL_SUCCESS / FAILED
      "recordsProcessed" = 148,
      "recordsFailed" = 0,
      "completedAt" = NOW(),
      "errorDetails" = '{"unmappedSkus": ["SKU-A", "SKU-B"]}'
    WHERE id = 'cuid_123';
    ```
*   **Goal**: Computes execution duration (`completedAt` minus `startedAt`) and registers failures or unmapped codes for UI alerts.

---

## 3. How Different Modules Connect

Supplywise integrates these core building blocks:

```
  ┌──────────────────────────────────────────────────────────┐
  │                        User Browser                      │
  └─────────────────────────────┬────────────────────────────┘
                                │ tRPC Client Requests
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │                 Next.js Server Middleware                │ <── clerk JWT user Auth
  └─────────────────────────────┬────────────────────────────┘
                                │ Wakes up
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │                    Inngest Job Queue                     │ <── Periodically runs background tasks
  └─────────────────────────────┬────────────────────────────┘
                                │ Triggers
                                ▼
  ┌──────────────────────────────────────────────────────────┐
  │                       tRPC Routers                       │ <── Orchestrates DB & API clients
  └──────────────┬────────────────────────────┬──────────────┘
                 │                            │
                 │ Queries / Log Entries      │ HTTP API Calls
                 ▼                            ▼
  ┌─────────────────────────────┐   ┌────────────────────────┐
  │     PostgreSQL Database     │   │   External API Client  │ <── Rate Limit check & auth tokens
  │  (orders, sync_logs, skus)  │   │  (packages/integrations)│
  └─────────────────────────────┘   └────────────────────────┘
```
