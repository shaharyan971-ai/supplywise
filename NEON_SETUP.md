# Neon Production Database Setup

Create a production PostgreSQL database on Neon for SupplyWise.

## Step 1: Create a Neon project (web console)

1. Go to **[console.neon.tech](https://console.neon.tech)** and sign in (or create an account).
2. Click **New Project**.
3. Set:
   - **Project name:** `supplywise` (or any name)
   - **Region:** `US East (N. Virginia)` or closest to your Vercel region
   - **PostgreSQL version:** 16 (default)
4. Click **Create project**.

## Step 2: Get connection strings

After the project is created:

1. On the **Dashboard**, open the **Connection details** panel.
2. Choose **Pooled connection** (recommended for serverless/Vercel).
3. Copy the connection string. It looks like:
   ```
   postgresql://username:password@ep-xxx-xxx.us-east-1.aws.neon.tech/neondb?sslmode=require
   ```

For Neon, you can use the **same URL** for both `DATABASE_URL` and `DIRECT_URL` when using the pooled connection. If you see separate "Pooled" and "Direct" URLs, use:
- **DATABASE_URL** = Pooled URL (port 5432 or pooler endpoint)
- **DIRECT_URL** = Direct URL (for migrations)

## Step 3: Apply the schema

From your project root, run:

```bash
cd packages/database
DATABASE_URL="your-neon-connection-string" DIRECT_URL="your-neon-connection-string" npx prisma db push
```

Replace `your-neon-connection-string` with the URL from Step 2.

## Step 4: Add to Vercel

1. Vercel Dashboard → Your project → **Settings** → **Environment Variables**
2. Add:
   - `DATABASE_URL` = your Neon connection string
   - `DIRECT_URL` = same (or direct URL if different)
3. Set both for **Production**.
4. Redeploy.

## Quick reference

| Variable       | Value                                      |
| -------------- | ------------------------------------------ |
| `DATABASE_URL` | `postgresql://...@ep-xxx.neon.tech/neondb?sslmode=require` |
| `DIRECT_URL`   | Same as above (Neon pooled works for both) |
