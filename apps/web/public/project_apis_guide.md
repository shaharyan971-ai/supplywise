# 🔌 Supplywise Project API Reference Directory

This document details all APIs utilized in the Supplywise codebase. It is split into **Internal tRPC APIs** (which power the frontend dashboard), **External Integration APIs** (which interface with marketplaces like Fynd OMS), and **Background Event/Cron APIs** (handled via Inngest).

---

## 1. Internal tRPC APIs (App Backend)

Supplywise uses **tRPC** for type-safe client-server communications. These procedures are located in [`apps/web/src/server/api/routers`](file:///c:/Users/ancus/Desktop/supplywise-main/apps/web/src/server/api/routers).

### SKU Catalog Router (`sku.ts`)
*   `sku.list`: (Query) Retrieves organization SKUs list with pagination, search filter, and category.
*   `sku.getById`: (Query) Retrieves full details for a single SKU.
*   `sku.create`: (Mutation) Adds a new catalog SKU.
*   `sku.update`: (Mutation) Modifies an existing SKU.
*   `sku.delete`: (Mutation) Deletes a SKU.
*   `sku.importCsv`: (Mutation) Processes CSV imports for catalog items in bulk.

### Inventory Router (`inventory.ts`)
*   `inventory.list`: (Query) Retrieves inventory levels with details like Quantity on Hand, Reserved, Available, and In Transit.
*   `inventory.getDetailsBySku`: (Query) Returns SKU levels across different warehouse locations.
*   `inventory.getWarehouseStock`: (Query) Returns stock metrics per warehouse.

### Order Router (`order.ts`)
*   `order.list`: (Query) Retrieves customer orders, shipment status, Courier, and payment details.
*   `order.getById`: (Query) Retrieves order line-item details.
*   `order.updateStatus`: (Mutation) Manually forces order status changes.

### Forecasting & Demand Router (`forecast.ts` / `demand.ts`)
*   `forecast.getRecent`: (Query) Fetches recent predicted demand timelines, bounds, and confidence values.
*   `forecast.generateNew`: (Mutation) Triggers manual forecasting run.
*   `demand.getHistory`: (Query) Retrieves historical sales quantities and stockout metrics.

### Vendor & Purchase Order Router (`vendor.ts` / `purchase-order.ts`)
*   `vendor.list`: (Query) Lists suppliers.
*   `vendor.create`: (Mutation) Adds a new supplier.
*   `purchaseOrder.list`: (Query) Retrieves Purchase Orders (POs) sent to suppliers.
*   `purchaseOrder.create`: (Mutation) Drafts a new PO.
*   `purchaseOrder.updateStatus`: (Mutation) Transition PO status (e.g., `DRAFT` ➡️ `SUBMITTED` ➡️ `SHIPPED` ➡️ `RECEIVED`).

---

## 2. Integration tRPC Router (`integration/index.ts` & `integration/fynd.ts`)

This router coordinates integration actions with external channels.

### General Integrations
*   `integration.list`: Lists active integrations (Shopify, Fynd, Amazon).
*   `integration.getBySource`: Gets configuration metrics for a specific source.

### Fynd OMS Integration
*   `integration.fynd.connect`: Saves encrypted credentials.
*   `integration.fynd.disconnect`: Disconnects integration state.
*   `integration.fynd.syncOrders`: Pulls orders from Fynd OMS and writes to the DB.
*   `integration.fynd.syncInventory`: Syncs listings from Fynd and writes to the DB.
*   `integration.fynd.updatePrice`: Outbound sync to update prices on Fynd.
*   `integration.fynd.pushInventory`: Outbound sync to push inventory quantities to Fynd.
*   `integration.fynd.cancelOrder`: Requests cancellation on Fynd bags.
*   `integration.fynd.confirmOrder`: Confirms order shipment on Fynd.
*   `integration.fynd.packOrder`: Marks shipment bags as packed on Fynd.
*   `integration.fynd.dispatchOrder`: Signals order dispatch.
*   `integration.fynd.updateInvoice`: Attaches invoice details to a Fynd order.
*   `integration.fynd.updateAwb`: Updates AWB tracking details for self-ship orders.

---

## 3. External Integration REST APIs (Fynd Client)

These REST endpoints are implemented in the [`FyndClient`](file:///c:/Users/ancus/Desktop/supplywise-main/packages/integrations/src/fynd-client.ts) class to make outward calls to the marketplace APIs.

| Area | HTTP Method | Endpoint URL | Description |
| :--- | :---: | :--- | :--- |
| **Auth** | `POST`/`GET` | `/aggregator/v1/token` | Resolves OAuth short-lived access token |
| **IMS v3** | `GET` | `/ims/v3/inventory` | Fetches active stock quantity lists |
| **IMS v3** | `GET` | `/ims/v3/listings` | Fetches listed products and catalogs |
| **IMS v3** | `GET` | `/ims/v3/listings/count` | Returns total product count |
| **IMS v3** | `PUT` | `/ims/v3/price` | Updates ESP (Effective Selling Price) and MRP |
| **IMS v3** | `PUT` | `/ims/v3/inventory` | Push stock updates to the marketplace |
| **OMS v3** | `GET` | `/oms/v3/shipment` | Pulls shipments lists based on statuses |
| **OMS v3** | `GET` | `/oms/v3/shipment/history` | Pulls historical shipments (production only) |
| **OMS v3** | `GET` | `/oms/v3/shipment/info` | Fetches details for specific shipments |
| **OMS v3** | `POST` | `/oms/v3/shipment/cancel` | Cancels specific items / bags |
| **OMS v3** | `POST` | `/oms/v3/shipment/confirm` | Confirms shipment bags |
| **OMS v3** | `POST` | `/oms/v3/shipment/pack` | Marks shipments as packed |
| **OMS v3** | `POST` | `/oms/v3/shipment/dispatch` | Marks shipments as dispatched |
| **OMS v3** | `POST` | `/oms/v3/shipment/invoiceUpdate` | Uploads invoice numbers and package details |
| **OMS v3** | `PUT` | `/oms/v3/shipment/awb` | Attaches self-ship courier AWB details |
| **OMS v3** | `POST` | `/oms/v3/shipment/courierDetails` | Retrieves tracking status |
| **OMS v3** | `POST` | `/oms/v3/shipment/invoice` | Downloads shipment customer invoice PDF |
| **OMS v3** | `POST` | `/oms/v3/shipment/labels` | Downloads label packing slip PDF |

---

## 4. Background Job & Worker APIs (Inngest)

Supplywise registers background job handlers inside the **Inngest Engine** (`apps/web/src/inngest/functions.ts`) to run routine automation tasks.

*   `sync-fynd-orders` (Cron `*/15 * * * *`): Syncs orders from Fynd OMS every 15 minutes.
*   `sync-fynd-inventory` (Cron `*/15 * * * *`): Syncs stock levels from Fynd every 15 minutes.
*   `build-demand-history-recent` (Cron `15 * * * *`): Rebuilds sales demand records for the last 14 days every hour.
*   `build-demand-history-nightly` (Cron `10 2 * * *`): Rebuilds sales demand records for the last 90 days nightly.
*   `generate-forecasts-nightly` (Cron `40 2 * * *`): Computes machine learning stock replenishment forecasts nightly.
*   `backtest-forecasts-nightly` (Cron `20 3 * * *`): Audits accuracy of predictions by backtesting history nightly.
