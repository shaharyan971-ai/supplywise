# 📦 Supplywise

Supplywise is an intelligent inventory forecasting and supply chain automation platform. It connects with sales channels and logistics endpoints (such as **Fynd Konnect**) to periodically ingest inventory levels, orders, and listing details. It then builds historical demand timelines and runs machine learning models to generate stock replenishment forecasts and automate Purchase Order (PO) creation for suppliers.

---

## 🚀 Key Features
1. **Automated Synchronization**: Ingests catalog listings, stock levels, and shipments every 15 minutes.
2. **Telemetry Audit Logs**: Tracks every sync job in the `sync_logs` table with processing metrics and error details.
3. **Demand History Building**: Consolidates sales logs into daily demand metrics.
4. **Machine Learning Forecasting**: Predicts future stock requirements and calculates safety stocks.
5. **Purchase Order Generation**: Automatically drafts supplier purchase orders based on forecast deficit.

---

## 🛠️ Local Setup Guide

Follow these steps to run Supplywise on your local machine:

### 1. Prerequisites
*   **Node.js**: Version 18 or higher.
*   **pnpm**: Version 8 or 9 (workspace manager).
*   **PostgreSQL**: A local instance or cloud database (e.g., Neon).
*   **Upstash Redis**: An active Redis database for distributed rate limiting.

### 2. Install Dependencies
Run the installation command in the root folder:
```bash
pnpm install
```

### 3. Environment Configuration
Copy the environment variables template and configure it:
```bash
cp apps/web/.env.example apps/web/.env
```
Ensure you fill in:
*   `DATABASE_URL` / `DIRECT_URL`: Your PostgreSQL connections.
*   `CLERK_SECRET_KEY` / `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk authentication keys.
*   `CREDENTIALS_ENCRYPTION_KEY`: A 64-character hex key to encrypt remote integration secrets.
*   `UPSTASH_REDIS_URL` / `UPSTASH_REDIS_TOKEN`: Redis rate-limiter credentials (optional, falls back to in-memory if empty).

### 4. Database Setup & Migrations
Create tables and indexes (including GIN indexes for JSONB search matching):
```bash
pnpm --filter database db:migrate
```

### 5. Running the Application
Start the development server (runs the Next.js web portal on `9090` and the Python ML service on `8000`):
```bash
pnpm dev
```
Open [http://localhost:9090](http://localhost:9090) in your browser.

---

## 🔌 API Integrations

Supplywise interfaces with **Fynd Konnect (IMS & OMS v3)**:
*   **IMS v3 (Inventory Management)**: Fetch listings count (`GET /ims/v3/listings/count`), list catalog (`GET /ims/v3/listings`), update ESP/MRP pricing (`PUT /ims/v3/price`), and push stock levels (`PUT /ims/v3/inventory`).
*   **OMS v3 (Order Management)**: Query shipments (`GET /oms/v3/shipment`), cancel bags (`POST /oms/v3/shipment/cancel`), confirm shipments (`POST /oms/v3/shipment/confirm`), update invoice numbers (`POST /oms/v3/shipment/invoiceUpdate`), and update self-ship tracking (`PUT /oms/v3/shipment/awb`).

---

## 🔄 Expected Behavior (After Fetching Inventory)

When the inventory synchronization runs:
1.  **Catalog Update**: Product listings and location warehouses are mapped. If new items are found, they are upserted into the `Warehouse` table.
2.  **SKU Mapping Check**: The sync engine resolves the retrieved SKU codes. Any SKUs present in the Fynd channel that are missing in the local Supplywise catalog are recorded as warnings inside the `sync_logs.errorDetails` array.
3.  **Stock Reconciliation**: Active stock levels (Quantity on Hand, reserved, and available) are updated in the `Inventory` table per SKU-warehouse pair.
4.  **Demand & Forecasting Input**: The refreshed stock levels feed into the nightly forecasting pipeline to recalculate days-of-inventory (DOI) and trigger safety-stock warnings.
5.  **Log Entries**: A new success log is written to the `sync_logs` table, recording `startedAt`, `completedAt`, `status` (`SUCCESS` or `PARTIAL_SUCCESS`), and the count of processed items.
