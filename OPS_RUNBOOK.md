# SupplyWise Operational Runbook – Forecasting & Stockout Prevention

## 1. Daily data pipeline simulation

1. **Trigger Fynd sync jobs**
   - Ensure Inngest dashboard shows `sync-fynd-orders` and `sync-fynd-inventory` running every 15 minutes.
   - Confirm `Integration.lastSyncAt`, `lastSyncStatus`, and `lastSyncError` update in the Integrations page.
2. **Verify DemandHistory**
   - Run the \"Build Demand History\" action from the Forecasts page if needed.
   - Check that `DemandHistory` rows exist for the last 90 days for representative SKUs.
3. **Verify forecasts**
   - Ensure nightly `generate-forecasts-nightly` job runs successfully in Inngest.
   - Confirm the Forecasts page shows a recent \"Last forecast update\" timestamp.
4. **Verify reorder recommendations**
   - Visit the Forecasts page and confirm:
     - Critical/high urgency items appear at the top.
     - Confidence badges (High/Low or %) look reasonable.
     - You can create a Purchase Order from selected recommendations end-to-end.

## 2. Failure simulations

### 2.1 Invalid Fynd credentials

1. Temporarily change Fynd integration credentials for a test organization.
2. Allow the next scheduled `sync-fynd-orders` job to run.
3. Expected:
   - Job fails and writes a `SyncLog` with `status=FAILED`.
   - The corresponding Integration row is updated to `status=ERROR` with `lastSyncError` set.
   - Integrations UI shows the error message.

### 2.2 ML service outage

1. Stop or misconfigure the ML FastAPI service (or point `ML_SERVICE_URL` to an invalid host in a staging environment).
2. Trigger `generate-forecasts-nightly` manually or wait for the next schedule.
3. Expected:
   - Forecast job logs a clear error per SKU and increments its `failed` counter.
   - Backtest job skips gracefully if no forecasts are available.
   - The rest of the app (orders, inventory, integrations UI) remains functional.

### 2.3 HTTP 429 / transient errors

1. Configure Fynd sandbox to throttle or simulate 429s (if supported), or temporarily hard-code a 429 response in staging.
2. Trigger `sync-fynd-orders` or `sync-fynd-inventory`.
3. Expected:
   - Inngest retries with backoff according to its configuration.
   - If retries are exhausted, Integration `lastSyncStatus` becomes `FAILED` and `status` may become `ERROR`.

## 3. Security & rate limiting

1. Ensure `REDIS_URL` is configured in production if you enable distributed rate limiting.
2. Confirm that:
   - Public webhook endpoints (e.g. `/api/webhooks/fynd`) validate secrets and reject malformed requests.
   - Authenticated routes remain protected by Clerk middleware.
3. Periodically review logs for suspicious access patterns and tighten limits or add additional checks as needed.

## 4. Go-live checklist (forecasting-specific)

- Data freshness:
  - Orders and inventory sync automatically at least every 15 minutes.
  - DemandHistory and Forecast tables are populated for the last 90 days.
- Forecast quality:
  - Backtest metrics (MAPE/MAE) are populated for core SKUs.
  - Low-confidence SKUs are clearly marked.
- User workflow:
  - Buyers can see critical/high urgency items and create POs without errors.
  - Confidence and \"last updated\" indicators are visible and understandable.

