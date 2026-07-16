# 🗄️ Database Maintenance, Audit Logs, and Endpoints Guide

This guide describes how synchronization logs, audit history, and API endpoint details are captured and maintained in **Supplywise**. It also provides best practices for managing this log database to ensure high performance and low storage costs.

---

## 1. How Logs Work in Supplywise

In Supplywise, log histories are captured to track the status of background integrations (e.g., Fynd OMS, Shopify, Amazon Seller/Vendor) and monitor API activity.

### The SyncLog Database Model
Logs are stored in the PostgreSQL database using the `SyncLog` model (mapped to the `sync_logs` table).

```prisma
model SyncLog {
  id               String    @id @default(cuid())
  integrationId    String
  dataType         String    // e.g., "INVENTORY", "ORDERS", "CATALOG"
  status           SyncStatus // SUCCESS, PARTIAL_SUCCESS, FAILED
  recordsProcessed  Int       @default(0)
  recordsFailed    Int       @default(0)
  errorDetails     Json?     // Detailed error arrays or failure messages
  startedAt        DateTime  @default(now())
  completedAt      DateTime?

  integration Integration @relation(fields: [integrationId], references: [id], onDelete: Cascade)

  @@map("sync_logs")
  @@index([integrationId])
  @@index([integrationId, startedAt])
}
```

### Why Logs are Critical
1. **Traceability**: Allows administrators to view when synchronization ran, what data was fetched, and how many items were processed.
2. **Error Debugging**: The `errorDetails` JSON column stores rich details such as unmapped SKUs or network failure messages from remote APIs.
3. **Analytics**: Used to calculate integration performance metrics (success rate, average records processed per day).

---

## 2. API Endpoint Monitoring & Authentication

Supplywise connects to multiple external sales channels and logistics platforms.

### Authentication Types Used
* **User Authentication**: Managed via **Clerk** JWTs, securing all frontend and backend tRPC/REST endpoints.
* **External Integration Auth**:
  * **OAuth 2.0**: Used for Shopify and Amazon Seller/Vendor integrations.
  * **API Token / Secret Key**: Used for custom webhooks and standard REST/GraphQL channels (e.g., Fynd).
  * **Hmac Signatures**: Secures incoming integration webhooks to prevent spoofing.

### External Endpoint Call Logging
When calling external APIs, log entries capture:
1. **Request Endpoint**: URL path called.
2. **Method**: `GET`, `POST`, `PUT`, `DELETE`.
3. **Response Status**: HTTP Code (e.g., `200 OK`, `401 Unauthorized`, `429 Too Many Requests`).
4. **Latency/Duration**: Time in milliseconds for the API call to complete.

---

## 3. Database Maintenance Best Practices

As background syncs run frequently (e.g., every 15 minutes), the `sync_logs` table can grow extremely large over time. Implement these strategies to maintain database health:

### A. Automatic Log Purging (Data Retention Policy)
To prevent table bloat, set up a cron job or scheduled task to delete logs older than 30 or 90 days.

#### SQL Purge Query:
```sql
-- Delete logs older than 90 days
DELETE FROM sync_logs 
WHERE "startedAt" < NOW() - INTERVAL '90 days';
```

### B. Table Partitioning (For High Volume Logs)
If your integrations process millions of rows daily, partition the `sync_logs` table by month using PostgreSQL range partitioning:

```sql
-- Create a partitioned table structure
CREATE TABLE sync_logs_partitioned (
    id VARCHAR(255) NOT NULL,
    "integrationId" VARCHAR(255) NOT NULL,
    "dataType" VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL,
    "recordsProcessed" INT DEFAULT 0,
    "recordsFailed" INT DEFAULT 0,
    "errorDetails" JSONB,
    "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
    "completedAt" TIMESTAMP WITH TIME ZONE,
    PRIMARY KEY (id, "startedAt")
) PARTITION BY RANGE ("startedAt");

-- Example: Partition for June 2026
CREATE TABLE sync_logs_y2026m06 PARTITION OF sync_logs_partitioned
    FOR VALUES FROM ('2026-06-01 00:00:00+00') TO ('2026-07-01 00:00:00+00');
```
*Benefits*: Purging old data becomes as simple and fast as dropping an old partition table (`DROP TABLE sync_logs_y2026m05`), which takes milliseconds and generates zero table fragmentation.

### C. Performance Indexing
Ensure indices are maintained for query speeds in the dashboard UI.
* Already present in Prisma: `@@index([integrationId, startedAt])` which speeds up queries displaying the history of a specific integration.

---

## 4. How to Inspect Live Logs

To query active logs directly from the PostgreSQL instance, run:

```sql
-- Get latest failed synchronizations
SELECT "dataType", status, "recordsProcessed", "recordsFailed", "errorDetails", "startedAt"
FROM sync_logs
WHERE status = 'FAILED'
ORDER BY "startedAt" DESC
LIMIT 10;
```
