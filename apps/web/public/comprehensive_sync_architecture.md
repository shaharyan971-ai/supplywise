# 📘 Supplywise Sync Engine: Architectural & Database Specification

This document provides a senior-level backend engineering specification of the background synchronization engine in **Supplywise**. It covers logging lifecycles, API workflows, module boundaries, database transactions, and rate limiting details.

---

## 1. Sequence Diagram (End-to-End Sync Engine Flow)

This diagram details the sequence of operations from the Inngest Scheduler down to the PostgreSQL Database and External API (Fynd).

```mermaid
sequenceDiagram
    autonumber
    participant Scheduler as Inngest Engine (Cron)
    participant JobRunner as Job Runner (fynd-sync.ts)
    participant Router as tRPC Router (integration/fynd.ts)
    participant Db as PostgreSQL (Prisma Client)
    participant ApiClient as API Client (fynd-client.ts)
    participant Marketplace as Fynd OMS API (Remote)

    %% PHASE 1: Job Trigger
    Note over Scheduler: PHASE 1: Trigger (Cron 15m)<br/>e.g. 12:00:00.000 UTC (T+0.0s)
    Scheduler->>JobRunner: Execute runFyndOrderSyncJob()
    
    %% PHASE 2: Fetch Credentials
    Note over JobRunner: PHASE 2: Get Integration info<br/>e.g. 12:00:00.500 UTC (T+0.5s)
    JobRunner->>Db: SELECT * FROM integrations WHERE status = 'ACTIVE'
    Db-->>JobRunner: Returns Integration Record (Encrypted credentials)
    
    %% PHASE 3: Router Init & SyncLog INSERT
    Note over JobRunner: Mocks Context (userId: "system")
    JobRunner->>Router: syncOrders(dateRange)
    Note over Router: PHASE 3: Create telemetry log<br/>e.g. 12:00:01.200 UTC (T+1.2s)
    Router->>Db: INSERT INTO sync_logs (status: PARTIAL_SUCCESS)
    Db-->>Router: Returns SyncLog CUID

    %% PHASE 4: API Request & Token Resolution
    Note over Router: Decrypts Credentials & Instantiates FyndClient
    Router->>ApiClient: getShipments(params)
    Note over ApiClient: PHASE 4: Call external API<br/>e.g. 12:00:02.000 UTC (T+2.0s)
    rect rgb(240, 248, 255)
        Note over ApiClient: Resolves & Caches Token in Memory
        ApiClient->>Marketplace: GET /oms/v3/shipment (x-access-token)
        Marketplace-->>ApiClient: Returns Order/Shipment Payload (200 OK)
    end
    ApiClient-->>Router: Parsed JSON shipments list

    %% PHASE 5: Database Upserts & Reconciles
    Note over Router: PHASE 5: Database Processing<br/>e.g. 12:00:04.000 - 12:00:10.500 UTC
    loop For each order item in payload
        Router->>Db: findSkuBySourceMapping()
        Db-->>Router: Returns SKU Record (or null)
        Router->>Db: db.order.upsert() (Conflict on orgId_source_externalOrderId)
        Router->>Db: db.orderItem.upsert()
    end
    Router->>Db: db.orderItem.deleteMany() (Reconcile deleted items)

    %% PHASE 6: Complete SyncLog UPDATE
    Note over Router: PHASE 6: Log Finalization<br/>e.g. 12:00:11.200 UTC (T+11.2s)
    Router->>Db: UPDATE sync_logs SET status = 'SUCCESS', completedAt = NOW()
    Db-->>Router: Confirm log finalized
    
    Router-->>JobRunner: Returns sync statistics
    JobRunner->>Db: UPDATE integrations SET lastSyncAt = NOW(), lastSyncStatus = 'SUCCESS'
    JobRunner-->>Scheduler: Return status ok
```

---

## 2. Sync Log System with Timestamps

Every background synchronization job registers logs in the `sync_logs` table. This section documents when, how, and why logs are written.

### Log Write Points in Codebase
Log operations occur at two specific phases within the tRPC router methods: `syncOrders` and `syncInventory` in [`apps/web/src/server/api/routers/integration/fynd.ts`](file:///c:/Users/ancus/Desktop/supplywise-main/apps/web/src/server/api/routers/integration/fynd.ts).

#### 1. The INSERT Operation (Phase 3 Initiation)
*   **Trigger Moment**: `T+1.2s` (e.g., `12:00:01.200 UTC`). It occurs immediately after credentials are decrypted and prior to initiating any network requests to the external marketplace API.
*   **Fields Written**:
    *   `id`: Automatically generated cuid string.
    *   `integrationId`: String identifier of the parent integration.
    *   `dataType`: `"orders"` or `"inventory"`.
    *   `status`: `SyncStatus.PARTIAL_SUCCESS` (marks the job as active/in-progress).
    *   `recordsProcessed`: `0`
    *   `recordsFailed`: `0`
    *   `startedAt`: Automatically set to current date/time via database `DEFAULT now()`.
    *   `completedAt`: `null`
    *   `errorDetails`: `null`
*   **Prisma Query**:
    ```typescript
    const syncLog = await db.syncLog.create({
      data: {
        integrationId: integration.id,
        dataType: "orders", // or "inventory"
        status: SyncStatus.PARTIAL_SUCCESS,
        recordsProcessed: 0,
        recordsFailed: 0,
      },
    });
    ```

#### 2. The UPDATE Operation (Phase 6 Finalization)
*   **Trigger Moment**: `T+11.2s` (e.g., `12:00:11.200 UTC`). Executes within the `try` block wrapper once all listings/orders are upserted, or inside the `catch` block if a fatal integration failure occurs.
*   **Scenario A: Batch Successful Completion** (No errors, or partial failures processing single entries).
    *   `status`: `SyncStatus.SUCCESS` if `failed === 0`, otherwise `SyncStatus.PARTIAL_SUCCESS`.
    *   `recordsProcessed`: Integer count of successfully upserted items.
    *   `recordsFailed`: Integer count of items that failed processing.
    *   `errorDetails`: If unmapped SKUs were detected, stores the list as `{ unmappedSkus: string[] }`. Otherwise, resolves to `null`.
    *   `completedAt`: `new Date()` (the exact final timestamp).
    *   **Prisma Query**:
        ```typescript
        await db.syncLog.update({
          where: { id: syncLog.id },
          data: {
            status: failed === 0 ? SyncStatus.SUCCESS : SyncStatus.PARTIAL_SUCCESS,
            recordsProcessed: processed,
            recordsFailed: failed,
            errorDetails: unmappedSkus.size > 0 ? { unmappedSkus: Array.from(unmappedSkus) } : undefined,
            completedAt: new Date(),
          },
        });
        ```
*   **Scenario B: Fatal Integration Failure** (API Timeout, Network Dropped, or Invalid Auth).
    *   `status`: `SyncStatus.FAILED`.
    *   `recordsProcessed`: Count of records upserted prior to the exception.
    *   `recordsFailed`: Count of records failed processing prior to the exception.
    *   `errorDetails`: `{ message: string }` capturing the error message.
    *   `completedAt`: `new Date()`.
    *   **Prisma Query**:
        ```typescript
        await db.syncLog.update({
          where: { id: syncLog.id },
          data: {
            status: SyncStatus.FAILED,
            recordsProcessed: processed,
            recordsFailed: failed,
            errorDetails: err instanceof Error ? { message: err.message } : {},
            completedAt: new Date(),
          },
        });
        ```

### Log Duration Computation
Log duration is calculated at query/read-time dynamically as:
$$\text{Duration} = \text{completedAt} - \text{startedAt}$$
If a job is running or crashed, `completedAt` is `null`, indicating the duration is indefinite (zombie process).

### Real-World JSON Examples for `errorDetails`
*   **Unmapped SKUs Warning**:
    ```json
    {
      "unmappedSkus": [
        "T11115",
        "RAY-SUIT-A-104",
        "SMALL221"
      ]
    }
    ```
*   **System Failure**:
    ```json
    {
      "message": "Fynd API request timed out (15s exceeded)"
    }
    ```

### Why Logs are Opened Before the API Call
Opening the log record in `PARTIAL_SUCCESS` before calling the API ensures **job visibility and zombie detection**.
*   **The Problem**: If the server crashes, experiences an out-of-memory error, or restarts mid-API call, a log created *after* the request would never exist.
*   **The Mitigation**: By writing the initial record first, the system guarantees an audit trail is created. If a job remains stuck in `PARTIAL_SUCCESS` and `completedAt` is null for over an hour, monitoring scripts can automatically flag it as a failed/crashed execution.

---

## 3. Full API Workflow (End-to-End)

The project leverages a central API client [`FyndClient`](file:///c:/Users/ancus/Desktop/supplywise-main/packages/integrations/src/fynd-client.ts) to interface with the external Fynd Marketplace.

### Trigger Entry Points
1.  **Orders Sync**: Initiated by `syncOrders` in `fynd.ts` router using `client.getShipments()`.
2.  **Inventory Sync**: Initiated by `syncInventory` in `fynd.ts` router using `client.getListings()`.

### Request Configuration Details
*   **Auth Protocol**: Custom OAuth tokens resolved via `x-access-token` header.
*   **Endpoint Address**: `env.FYND_API_URL` (e.g., sandbox `https://api.uat.fynd.com` or production `https://api.fynd.com`).
*   **Header Shape**:
    ```http
    GET /oms/v3/shipment?orderStatus=CREATED&pageNumber=0&pageSize=50 HTTP/1.1
    Host: api.fynd.com
    Content-Type: application/json
    x-access-token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
    ```

### Access Token Resolution Flow
Tokens are resolved dynamically in `FyndClient.resolveAccessToken()` using a multi-step caching strategy:
1.  **Sandbox Check**: If the target URL contains `uat` or `sandbox` and `env.SANDBOX_ACCESS_TOKEN` is configured, it bypasses authorization APIs and utilizes the static sandbox token.
2.  **Live Token Cache Check**: Checks the local, process-level `konnectTokenCache` map.
3.  **Expiry Calculation**: Checks if the token is valid:
    $$\text{cached.expiresAt} - 60,000 \text{ ms} > \text{Date.now()}$$
    *(Safety window of 60 seconds is subtracted from the expiration date to avoid token death mid-request).*
4.  **Token Refresh Handshake**: If expired or missing, it queries the authentication endpoint:
    *   **HTTP Route**: `GET` or `POST` `/aggregator/v1/token`
    *   **Payload**: Query params (or JSON body if `405 Method Not Allowed` is thrown on GET):
        ```json
        {
          "username": "client_username",
          "password": "client_password"
        }
        ```
    *   **Cache Retention**: Stores the returned token and computed expiry timestamp back in `konnectTokenCache`.

### Client Error, Retry, and Backoff Formula
Requests run inside a retry loop inside `FyndClient.request` configured for robustness:
*   **Socket Timeouts**: Handled via `AbortController` set to **15 seconds**. Throws a timeout error if exceeded.
*   **401 Unauthorized Errors**: Throws a `FyndApiError` immediately.
*   **429 Rate Limits**: Extracts the `Retry-After` header (defaults to 60 seconds). Pauses the process thread for `Retry-After` milliseconds, and performs the retry attempt.
*   **5xx Server Errors / Timeout Retries**:
    *   **Retries Limit**: `MAX_RETRY_ATTEMPTS = 3`.
    *   **Backoff Timing**: Doubles the pause delay for each retry:
        $$\text{Backoff Duration} = \min(\text{INITIAL\_BACKOFF\_MS} \times 2^{\text{attempt}}, \text{MAX\_BACKOFF\_MS})$$
        *   `INITIAL_BACKOFF_MS = 1000ms`
        *   `MAX_BACKOFF_MS = 10000ms`
*   **Final Failure Behavior**: If all 3 attempts fail, the client propagates the original error (`lastError`) up to the caller router.

---

## 4. Module Boundary Interactions

The sync cycle spans distinct layers in the architecture. Below is the input/output map for each boundary:

### 1. Inngest Scheduler ➡️ Job Runner
*   **Data Passed In**: None (triggered by Inngest Engine's cron schedule).
*   **Data Returned**: Promise resolving to JSON: `{ ok: boolean }` or `{ organizationsProcessed: number }`.
*   **Boundary Type**: Asynchronous (`await` wrapper).
*   **Error Handling**: If `runFyndOrderSyncJob()` throws, the error bubbles up to Inngest which records a failure status on the Inngest cloud dashboard.

### 2. Job Runner ➡️ tRPC Router
*   **Data Passed In**: The job runner creates a mock context using `createCallerFactory`:
    ```typescript
    const context = {
      db,
      userId: "system",
      orgId: null,
      organizationId: integration.organizationId,
      userRole: UserRole.OWNER,
    };
    ```
    *   *Why this is needed*: The tRPC router endpoints are protected by procedural middleware (`memberProcedure`, `adminProcedure`) that inspect the context for authorization. Background jobs lack cookie/JWT sessions, so the job runner constructs this mock payload directly.
*   **Data Returned**: Promise containing statistics:
    ```typescript
    {
      processed: number,
      failed: number,
      syncLogId: string,
      unmappedCount: number,
      unmappedSkus: string[]
    }
    ```
*   **Boundary Type**: Asynchronous.
*   **Error Handling**: The job runner wraps calls in `try/catch`. If the router throws, the job runner catches the exception and updates the integration table status to `ERROR` and logs `lastSyncError`, protecting the server process from crashing.

### 3. tRPC Router ➡️ API Client
*   **Data Passed In**:
    *   Integration credentials decrypted using:
        ```typescript
        decryptCredentials(integration.credentials, env.CREDENTIALS_ENCRYPTION_KEY)
        ```
    *   Constructor Parameters: `FyndClientConfig` (baseUrl, static token, and/or dynamic token resolver function).
*   **Data Returned**: Raw JavaScript Objects/Arrays parsed from marketplace JSON payloads.
*   **Boundary Type**: Asynchronous (`await`).
*   **Error Handling**: Router wraps API client calls inside a try-catch block. If the client fails after retries, the router catches it, updates the database `SyncLog` status to `FAILED`, updates `errorDetails` with the error message, and re-throws the error to the job runner.

---

## 5. Database Schema & Query Specification

This section documents every query and database table operation executed during the order sync cycle.

```
                  DATABASE OPERATION SEQUENCE
                  
  (1) SELECT active integrations
         │
         ▼
  (2) INSERT SyncLog (PARTIAL_SUCCESS)
         │
         ▼
  (3) SELECT SKU by Source Mapping
         │
         ▼
  (4) SELECT/INSERT Warehouse Location
         │
         ▼
  (5) UPSERT Order (Conflict on external ID)
         │
         ▼
  (6) SELECT OrderItem (Verify existence)
         │
         ▼
  (7) INSERT/UPDATE OrderItem
         │
         ▼
  (8) DELETE obsolete OrderItems (Reconcile)
         │
         ▼
  (9) UPDATE SyncLog (SUCCESS/PARTIAL_SUCCESS)
```

### Table 1: `integrations`
*   **Purpose**: Manages remote credentials and synchronization intervals.
*   **Columns Read**: `id`, `credentials`, `organizationId`, `source`, `status`.
*   **Columns Written**: `lastSyncAt`, `lastSyncStatus`, `lastSyncError`, `status`.
*   **Prisma Query (Job runner start)**:
    ```typescript
    db.integration.findMany({
      where: {
        source: IntegrationSource.FYND_OMS,
        status: IntegrationStatus.ACTIVE,
      },
    });
    ```

### Table 2: `sync_logs`
*   **Purpose**: Telemetry logs capturing integration runs.
*   **Columns Written (INSERT Phase 3)**: `integrationId`, `dataType`, `status` (`PARTIAL_SUCCESS`), `recordsProcessed` (`0`), `recordsFailed` (`0`).
*   **Columns Written (UPDATE Phase 6)**: `status` (`SUCCESS` / `PARTIAL_SUCCESS` / `FAILED`), `recordsProcessed`, `recordsFailed`, `errorDetails`, `completedAt`.
*   **Prisma Query (INSERT)**:
    ```typescript
    db.syncLog.create({
      data: {
        integrationId: integration.id,
        dataType: "orders",
        status: SyncStatus.PARTIAL_SUCCESS,
        recordsProcessed: 0,
        recordsFailed: 0,
      },
    });
    ```
*   **Prisma Query (UPDATE)**:
    ```typescript
    db.syncLog.update({
      where: { id: syncLog.id },
      data: {
        status: failed === 0 ? SyncStatus.SUCCESS : SyncStatus.PARTIAL_SUCCESS,
        recordsProcessed: processed,
        recordsFailed: failed,
        errorDetails: unmappedSkus.size > 0 ? { unmappedSkus: Array.from(unmappedSkus) } : undefined,
        completedAt: new Date(),
      },
    });
    ```

### Table 3: `skus`
*   **Purpose**: Standard catalog items.
*   **Columns Read**: `id`, `organizationId`, `internalSKU`, `sourceMapping`.
*   **Prisma Query (`findSkuBySourceMapping`)**:
    ```typescript
    db.sKU.findFirst({
      where: {
        organizationId,
        sourceMapping: {
          path: ["fynd"],
          equals: externalSkuId,
        },
      },
    });
    ```
    *If not matched on sourceMapping path, the router falls back to looking up the internal SKU column*:
    ```typescript
    db.sKU.findFirst({
      where: { organizationId, internalSKU: skuId },
    });
    ```

### Table 4: `orders`
*   **Purpose**: Customer order records.
*   **Columns Written (UPSERT)**: `organizationId`, `source`, `externalOrderId`, `orderNumber`, `orderDate`, `channel`, `totalAmount`, `currency`, `paymentType`, `orderStatus`.
*   **Conflict Key**: `organizationId_source_externalOrderId` (mapped to Postgres unique constraint `orders_organizationId_source_externalOrderId_key`).
*   **Prisma Query**:
    ```typescript
    db.order.upsert({
      where: {
        organizationId_source_externalOrderId: {
          organizationId,
          source: IntegrationSource.FYND_OMS,
          externalOrderId,
        },
      },
      create: {
        organizationId,
        source: IntegrationSource.FYND_OMS,
        externalOrderId,
        orderNumber,
        orderDate,
        channel,
        totalAmount,
        currency: "USD",
        paymentType,
        orderStatus,
      },
      update: {
        orderStatus,
        totalAmount,
      },
    });
    ```

### Table 5: `order_items`
*   **Purpose**: Links orders to specific inventory SKUs.
*   **Columns Written**: `orderId`, `skuId`, `quantity`, `unitPrice`, `totalPrice`.
*   **Reconcile Deletions**: Deletes items no longer returned in the payload.
*   **Prisma Queries**:
    ```typescript
    // SELECT: Check existence
    const existingItem = await db.orderItem.findFirst({
      where: { orderId: existingOrder.id, skuId: sku.id },
    });

    // UPDATE or INSERT
    if (existingItem) {
      await db.orderItem.update({
        where: { id: existingItem.id },
        data: { quantity, unitPrice, totalPrice },
      });
    } else {
      await db.orderItem.create({
        data: { orderId: existingOrder.id, skuId: sku.id, quantity, unitPrice, totalPrice },
      });
    }

    // DELETE: Reconcile deleted lines
    await db.orderItem.deleteMany({
      where: {
        orderId: existingOrder.id,
        skuId: { notIn: activeSkuIds },
      },
    });
    ```

### Transaction Boundaries & Partial Failure Risks
*   **No Database Transactions**: These database operations are run as **independent SQL commands** without utilizing Prisma's `$transaction` wrapper.
*   **The Risk**: If the server process dies midway, the database is left in a state of **partial synchronization** (e.g., 20 out of 50 orders are saved, and the `SyncLog` is left incomplete).
*   **The Mitigation**: Idempotency. Because the database relies on unique constraints and `upsert` calls (rather than simple inserts), subsequent executions of the sync job will overwrite partial data, reconciling the tables automatically without duplicate rows.

---

## 6. Rate Limiting and Token Lifecycles

This section details request throttling limits and OAuth token lifecycle mechanics.

### 1. InMemoryRateLimiter Implementation
*   **Class**: `InMemoryRateLimiter` in `fynd-client.ts`.
*   **Storage Structure**: In-memory `Map<string, number[]>` caching request timestamps.
*   **RPM Limit**: Configurable via `maxRequestsPerMinute` (defaults to **60 requests per minute**).
*   **Algorithm**:
    1. Reads request timestamps array from Map.
    2. Filters out timestamps older than 60 seconds:
       $$\text{recentTimestamps} = \text{timestamps}.filter(t \Rightarrow \text{Date.now}() - t < 60000)$$
    3. If `recentTimestamps.length >= maxRequestsPerMinute`, checks fail and the class throws `FyndRateLimitError`.
    4. Otherwise, appends the current timestamp to the array and returns true.
*   **Hit Behavior**: If the rate limit is hit, the thread pauses execution for the duration of the `Retry-After` header value (or 60 seconds if headers are missing) before retrying.

### 2. Token Lifecycle & Cache
*   **Location**: Process memory using a static global variable:
    ```typescript
    const konnectTokenCache: Map<string, { accessToken: string; expiresAt: number }>
    ```
*   **Expiration Detection**: Prior to any request, the client checks the cached token's absolute expiry timestamp. If it expires in less than 60 seconds, it initiates a token refresh.
*   **Token Refresh Handshake API Details**:
    *   **Endpoint**: `/aggregator/v1/token`
    *   **Method**: `GET` (falls back to `POST` JSON if HTTP status 405 is returned).
    *   **Payload**: `{ username, password }` basic credentials.
    *   **Output**: Parsed access token and calculated expiry interval.

---

## 7. Architectural Gaps & Recommendations

During code analysis, the following architectural gaps were identified:

1.  **No Token Cache Eviction on 401 Unauthorized**: If a cached token is invalidated on the marketplace server before its natural expiry date, the API client receives a `401 Unauthorized` error. However, `FyndClient` does not clear the invalid token from `konnectTokenCache`. The client will continue using the broken token until it reaches its expiry timestamp, producing successive auth failures.
    *   *Recommendation*: Catch 401 errors, evict the token key from `konnectTokenCache`, and trigger a refresh.
2.  **In-Memory Rate Limiter in Multi-Instance Environments**: Because the rate limiter is held in-memory within the local process heap, running multiple server instances (e.g., in Docker containers or Serverless functions) will scale the rate limit limit linearly (e.g., 3 instances = 180 RPM), leading to rate limit blocks on the marketplace side.
    *   *Recommendation*: Configure a centralized rate-limiter backend using Redis.
3.  **JSON Search Mapping Query Performance**: The `findSkuBySourceMapping` query uses jsonb matching on the `sourceMapping` column. Without a proper GIN index on this column, this query performs full-table scans, which will degrade database performance as the catalog scale increases.
    *   *Recommendation*: Ensure a jsonb GIN index is created on the `skus` table:
        ```sql
        CREATE INDEX idx_skus_source_mapping ON skus USING gin (sourceMapping);
        ```
