# Supplywise – Final Pre-Launch Checklist

> Consolidated from deployment, Fynd integration, and SDK analysis discussions.

---

## 1. Deployment & Infrastructure

| # | Item | Status |
|---|------|--------|
| 1.1 | Configure hosting (Vercel for app, Railway or similar for DB) | ⬜ Pending |
| 1.2 | Provision production PostgreSQL database | ⬜ Pending |
| 1.3 | Run database migrations in production | ⬜ Pending |
| 1.4 | Set `DATABASE_URL` and `DIRECT_URL` in production | ⬜ Pending |
| 1.5 | Configure Clerk production keys (`pk_live_`, `sk_live_`) | ⬜ Pending |
| 1.6 | Add Clerk secrets to GitHub / CI for deployments | ⬜ Pending |
| 1.7 | (Optional) Redis for rate limiting / caching | ⬜ Pending |
| 1.8 | (Optional) Sentry for error monitoring | ⬜ Pending |

---

## 2. Environment Variables

| # | Variable | Required | Notes |
|---|----------|----------|------|
| 2.1 | `DATABASE_URL` | Yes | Production DB connection string |
| 2.2 | `DIRECT_URL` | Yes | For migrations |
| 2.3 | `CLERK_SECRET_KEY` | Yes | Live key for production |
| 2.4 | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Live publishable key |
| 2.5 | `CLERK_WEBHOOK_SECRET` | Optional | If using Clerk webhooks |
| 2.6 | `FYND_API_URL` | Yes | Default: `https://fyndkonnect.konnect.uat.fyndx1.de` (sandbox) |
| 2.7 | `FYND_WEBHOOK_SECRET` | Optional | For Fynd order webhooks (when implemented) |
| 2.8 | `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Optional | For email notifications |
| 2.9 | `REDIS_URL` | Optional | For rate limiting |
| 2.10 | `ML_SERVICE_URL` / `ML_SERVICE_API_KEY` | Optional | For ML forecasting |

---

## 3. Fynd Integration Gaps

| # | Item | Current State | Action |
|---|------|---------------|--------|
| 3.1 | Inventory sync | Manual only (button click) | Add scheduled job (e.g. every 15 min) to poll `GET /ims/v3/inventory` |
| 3.2 | Order sync | Manual only (button click) | Add scheduled job or implement order webhooks |
| 3.3 | Order webhooks | Not implemented | Implement webhook handler for Fynd order events (`placed`, `bag_confirmed`, `delivery_done`, etc.) |
| 3.4 | Push inventory to Fynd | Client method exists, unused | Use `PUT /ims/v3/inventory` when Supplywise needs to push inventory to Fynd |
| 3.5 | Webhook endpoint | No route | Add API route (e.g. `/api/webhooks/fynd`) and configure URL in Fynd Konnect |

---

## 4. Quick Reference – Fynd API Usage

| Direction | Endpoint | Purpose |
|-----------|----------|---------|
| Fynd → Supplywise | `GET /oms/v3/shipment` | Pull orders (polling) |
| Fynd → Supplywise | `GET /ims/v3/inventory` | Pull inventory (polling) |
| Fynd → Supplywise | Webhooks (order events) | Real-time orders (not implemented) |
| Supplywise → Fynd | `PUT /ims/v3/inventory` | Push inventory updates (client ready, not used) |

---

## 5. Fynd Platform SDK vs Konnect – Does It Help?

**Source:** [Fynd Platform Client Libraries](https://docs.fynd.com/partners/commerce/sdk/latest/platform/client-libraries#introduction)

### Key Finding: Platform SDK ≠ Konnect API

| Aspect | Platform API / SDK | Konnect API (Supplywise uses) |
|--------|-------------------|-------------------------------|
| **Base URL** | `https://api.fynd.com` | `https://fyndkonnect.konnect.uat.fyndx1.de` |
| **Auth** | OAuth client credentials (company_id, api_key, api_secret) → Bearer token | `x-accesstoken` header (per-integration token) |
| **Purpose** | Manage single Fynd Commerce company (admin, catalog, orders) | Aggregator: connect OMS/WMS/ERP with marketplaces |
| **SDK** | `@gofynd/fdk-client-javascript` (PlatformClient, ApplicationClient) | No dedicated SDK – use REST directly |

### Verdict

- **The Platform SDK does NOT bridge Supplywise’s Konnect gaps.** It targets a different API (Platform) and auth model.
- Supplywise’s custom `FyndClient` in `packages/integrations` correctly uses Konnect endpoints and `x-accesstoken`.
- The Platform SDK could be useful only if you later add **direct Fynd Commerce** integration (without Konnect), e.g. for sellers who use Fynd Platform but not Konnect.

### Platform SDK Capabilities (for reference)

If you ever integrate with Fynd Platform directly:

- **Catalog:** `getInventories`, `addInventory`, `updateInventories`, `updateRealtimeInventory`, `updateLocationQuantity`
- **Orders:** `createOrder`, shipment/fulfillment APIs
- **Auth:** OAuth client credentials flow
- **Client:** `PlatformClient` from `@gofynd/fdk-client-javascript`

---

## 6. Database & Auth

| # | Item | Status |
|---|------|--------|
| 6.1 | Production DB migrations applied | ⬜ Pending |
| 6.2 | Clerk production environment configured | ⬜ Pending |
| 6.3 | Clerk webhook endpoint configured (if used) | ⬜ Pending |

---

## 7. Feature Completeness (Already Done)

| # | Item | Status |
|---|------|--------|
| 7.1 | Integration list router + Fynd connect/disconnect | ✅ Done |
| 7.2 | Integrations page with Fynd form, sync buttons | ✅ Done |
| 7.3 | Order router (list, getById) | ✅ Done |
| 7.4 | Orders page with filters, table, detail view | ✅ Done |
| 7.5 | PO PDF generation + download | ✅ Done |
| 7.6 | Resend email on PO creation | ✅ Done |

---

## Summary

**Must-have before launch:** 1.1–1.6, 2.1–2.4, 6.1–6.2  

**Recommended:** 3.1–3.2 (scheduled sync), 2.5–2.7 (webhooks)  

**Nice-to-have:** 3.3–3.5 (order webhooks), 2.8–2.10 (email, Redis, ML)  

**Platform SDK:** Does not replace or extend current Konnect integration. Keep using the existing `FyndClient` for Konnect.
