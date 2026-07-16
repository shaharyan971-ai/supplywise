# SupplyWise Environment Setup Guide

This guide documents all API keys and environment variables required for the application to work seamlessly across all environments.

---

## Required for Core App (Auth + Data)

### 1. Clerk Authentication

**Source:** [Clerk Dashboard → API Keys](https://dashboard.clerk.com/apps/app_39g7wa9PKMhTB9JNyffpDtnxtHR/instances/ins_39g7wWTiRg49QBoKiXVlQbqGntR/api-keys)

| Variable                                                              | Where to find                                              | Required                                |
| --------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`                                   | **Publishable key** (starts with `pk_test_` or `pk_live_`) | Yes – for sign-in/sign-up UI            |
| `CLERK_SECRET_KEY` sk_test_LsyeIoRt6n18WhwQeiWSCe8jhXU4cJpksb6J4WnBkY | **Secret key** (starts with `sk_test_` or `sk_live_`)      | Yes – for server-side auth              |
| `CLERK_WEBHOOK_SECRET`                                                | Webhooks → Add endpoint → Signing secret                   | Optional – only if using Clerk webhooks |

**Without these:** Auth will run in "keyless" dev mode (limited). Protected routes may behave unexpectedly.

### 2. Database

| Variable       | Description                           | Required |
| -------------- | ------------------------------------- | -------- |
| `DATABASE_URL` | PostgreSQL connection string          | Yes      |
| `DIRECT_URL`   | Same as DATABASE_URL (for migrations) | Yes      |

**Example (local):**

```
DATABASE_URL="postgresql://user:password@localhost:5432/supplywise"
DIRECT_URL="postgresql://user:password@localhost:5432/supplywise"
```

**Without these:** All tRPC API calls return 500. No data will load.

---

## Optional Integrations

### 3. Fynd OMS (Order & Inventory Sync)

| Variable              | Default                                     | Required               |
| --------------------- | ------------------------------------------- | ---------------------- |
| `FYND_API_URL`        | `https://fyndkonnect.konnect.uat.fyndx1.de` | No                     |
| `FYND_WEBHOOK_SECRET` | —                                           | No – only for webhooks |

Fynd credentials (API token) are stored in the database per integration, not in env.

### 4. Amazon SP-API (Phase 2)

| Variable                   | Default     | Required |
| -------------------------- | ----------- | -------- |
| `AMAZON_SP_API_REGION`     | `us-east-1` | No       |
| `AMAZON_LWA_CLIENT_ID`     | —           | No       |
| `AMAZON_LWA_CLIENT_SECRET` | —           | No       |

### 5. ML Forecast Service

| Variable                            | Default                 | Required                |
| ----------------------------------- | ----------------------- | ----------------------- |
| `ML_SERVICE_URL`                    | `http://localhost:8000` | No – only for forecasts |
| `ML_SERVICE_API_KEY`                | —                       | No                      |
| `NEXT_PUBLIC_ENABLE_ML_FORECASTING` | `false`                 | No                      |

### 6. Redis (Rate Limiting)

| Variable    | Required |
| ----------- | -------- |
| `REDIS_URL` | No       |

### 7. Monitoring (Sentry)

| Variable                 | Required |
| ------------------------ | -------- |
| `SENTRY_DSN`             | No       |
| `NEXT_PUBLIC_SENTRY_DSN` | No       |

---

## Quick Setup Checklist

### Minimum for local development

1. **Clerk** – Copy from [API Keys](https://dashboard.clerk.com/apps/app_39g7wa9PKMhTB9JNyffpDtnxtHR/instances/ins_39g7wWTiRg49QBoKiXVlQbqGntR/api-keys):

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_aGFyZHktcmFtLTg4LmNsZXJrLmFjY291bnRzLmRldiQ
CLERK_SECRET_KEY=sk_test_LsyeIoRt6n18WhwQeiWSCe8jhXU4cJpksb6J4WnBkY 2. **Database** – Create PostgreSQL DB and set:

- `DATABASE_URL`
- `DIRECT_URL`

3. **Create `.env.local`** in `apps/web/`:

   ```bash
   cp apps/web/.env.example apps/web/.env.local
   # Edit .env.local with your values
   ```

4. **Run migrations:**
   ```bash
   pnpm db:push
   ```

### Vercel deployment (production)

1. **Create production database** – See [NEON_SETUP.md](./NEON_SETUP.md) for Neon (recommended).
2. Set all required env vars in Vercel → Project → Settings → Environment Variables.
   - **FYND_API_URL** (optional): `https://fyndkonnect.konnect.uat.fyndx1.de` for Fynd sandbox. Omit trailing slash.
   - See [FYND_SANDBOX_SETUP.md](./FYND_SANDBOX_SETUP.md) for Fynd setup, Vercel logs, and test data.
3. **Apply schema to production DB** (required before first login):
   ```bash
   cd packages/database && DATABASE_URL="your-production-url" DIRECT_URL="your-production-url" npx prisma db push
   ```
   This creates/updates tables. Use `prisma migrate deploy` if you have migration files.
3. Ensure `DATABASE_URL` uses a **connection pooler** (e.g. Neon's pooled URL) for serverless—direct connections can hit connection limits.

### Skip validation (no DB)

For UI-only testing without a database:

```
SKIP_ENV_VALIDATION=1
```

Note: tRPC will still fail without a real DB; this only bypasses env validation at startup.

---

## Environment-Specific Notes

| Environment    | Clerk keys                                 | Database         |
| -------------- | ------------------------------------------ | ---------------- |
| **Local dev**  | Use **Test** keys (`pk_test_`, `sk_test_`) | Local PostgreSQL |
| **Staging**    | Test keys or separate Clerk instance       | Staging DB       |
| **Production** | Use **Live** keys (`pk_live_`, `sk_live_`) | Production DB    |

---

## Clerk Dashboard Quick Reference

- **API Keys:** Configure → API Keys
- **Organizations:** Configure → Organizations (for multi-tenant)
- **Users:** User Management
- **Webhooks:** Configure → Webhooks (if using `CLERK_WEBHOOK_SECRET`)
