# Fynd Sandbox Setup Guide

This guide covers adding test data to the Fynd Konnect sandbox, checking Vercel logs for sync errors, and ensuring `FYND_API_URL` is correctly configured.

---

## 1. Ensure FYND_API_URL is Set in Vercel

The Fynd Konnect sandbox base URL must be configured for production.

### Correct Value

| Variable       | Value                                           |
| -------------- | ----------------------------------------------- |
| `FYND_API_URL` | `https://fyndkonnect.konnect.uat.fyndx1.de`      |

**Important:** Do not include a trailing slash.

### How to Set in Vercel

1. Go to [Vercel Dashboard](https://vercel.com) → Your Project → **Settings** → **Environment Variables**
2. Add or edit:
   - **Key:** `FYND_API_URL`
   - **Value:** `https://fyndkonnect.konnect.uat.fyndx1.de`
   - **Environment:** Production, Preview, Development (as needed)
3. Redeploy the project for changes to take effect.

### Verification

- The app uses this URL for token generation (`/aggregator/v1/token`) and all Fynd API calls.
- If missing, the app falls back to the default in `env.mjs`, but explicit configuration is recommended for production.

---

## 2. Check Vercel Logs for Sync Errors

### Option A: Vercel Dashboard

1. Go to [Vercel Dashboard](https://vercel.com) → Your Project
2. Open the **Deployments** tab and select the latest deployment
3. Click **Functions** or **Logs** to view serverless function output
4. Trigger a sync (Integrations → Sync Orders / Sync Inventory) and watch for new log entries

### Option B: Vercel CLI

```bash
# Install Vercel CLI if needed
pnpm add -g vercel

# Link project (if not already)
vercel link

# Stream logs in real time
vercel logs --follow
```

Then run Sync Orders or Sync Inventory in the app and observe the output.

### What to Look For

- **Token errors:** `Konnect token error`, `401`, `Fynd access token`
- **API errors:** `Fynd API error`, `404`, `500`
- **Rate limits:** `429`, `Rate limit exceeded`
- **Database errors:** Prisma or connection issues

---

## 3. Add Test Data to Fynd Sandbox

The Fynd sandbox may be empty. SupplyWise syncs **orders** from `/oms/v3/shipment` and **inventory** from `/ims/v3/listings`. Both require data to exist in your Fynd Konnect account.

### Option A: Seed Script (Products + Inventory)

A script can create test products and set inventory using your Konnect credentials.

**Prerequisites:**

- Konnect username and password (same as used in SupplyWise Integrations)
- Node.js 18+

**Run the seed script:**

```bash
# From project root (after pnpm install)
FYND_API_URL="https://fyndkonnect.konnect.uat.fyndx1.de" \
FYND_KONNECT_USERNAME="your_username" \
FYND_KONNECT_PASSWORD="your_password" \
pnpm fynd:seed
```

The script will:

1. Fetch a token
2. Fetch metadata (departments, categories, brands, templates, tax rules, HS codes)
3. Create a test product (if metadata exists)
4. Update inventory for the product

**Note:** Product creation depends on your Fynd account having departments, categories, brands, and templates. If the account is empty, the script will report what’s missing.

### Option B: Fynd Commerce Dashboard (Manual)

If you have access to the Fynd Commerce / Konnect dashboard:

1. Create products via the catalog UI
2. Set inventory per location
3. Run Sync Inventory in SupplyWise

### Option C: Test Orders

Orders are created when customers place them on marketplaces (e.g. Fynd Store, GoFynd). There is no API to create test orders.

To get test orders:

1. Use a Fynd Store or marketplace linked to your Konnect account
2. Place one or more test orders
3. Run Sync Orders in SupplyWise

---

## 4. Troubleshooting

| Symptom                    | Possible cause                          | Action                                      |
| -------------------------- | --------------------------------------- | ------------------------------------------- |
| Empty inventory after sync | No products in Fynd                     | Run seed script or add products manually    |
| Empty orders after sync    | No orders in Fynd OMS                   | Place test orders via Fynd Store/marketplace|
| 401 on sync                | Invalid Konnect credentials             | Reconnect Fynd in Integrations with correct credentials |
| 404 on API calls           | Wrong `FYND_API_URL`                    | Set `FYND_API_URL` in Vercel (see §1)        |
| Sync completes, no errors  | Sandbox has no data                     | Add test data (see §3)                      |

---

## References

- [Fynd Konnect API Reference](https://documentation.fynd.com/konnect/apis/konnect.md)
- [Fetch Orders](https://documentation.fynd.com/konnect/channels/erp-wms/api-documentation/orders/get-orders)
- [Fetch Listings](https://documentation.fynd.com/konnect/apis/konnect/catalog/fetchlistings.md)
- [Create Product](https://documentation.fynd.com/konnect/apis/konnect/catalog/createproduct.md)
- [Update Inventory](https://documentation.fynd.com/konnect/apis/konnect/inventory/updateinventory.md)
