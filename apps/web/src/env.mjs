import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/**
 * Type-safe environment validation using Zod.
 * Fails fast with clear errors if required vars are missing.
 * @see https://t3.gg/docs/env
 */
export const env = createEnv({
  server: {
    DATABASE_URL: z.string().url(),
    DIRECT_URL: z.string().url(),
    REDIS_URL: z.string().url().optional(),
    CREDENTIALS_ENCRYPTION_KEY: z.string().length(64),
    CLERK_SECRET_KEY: z.string().min(1),
    CLERK_WEBHOOK_SECRET: z.string().optional(),
    INNGEST_EVENT_KEY: z.string().optional(),
    INNGEST_SIGNING_KEY: z.string().optional(),
    FYND_API_URL: z.string().url().default(process.env.SANDBOX_BASE_URL ?? "https://fyndkonnect.konnect.uat.fyndx1.de"),
    FYND_PROD_URL: z.string().url().default("https://fyndkonnect.konnect.fynd.com"),
    FYND_WEBHOOK_SECRET: z.string().optional(),
    SANDBOX_BASE_URL: z.string().url().default("https://fyndkonnect.konnect.uat.fyndx1.de"),
    SANDBOX_ACCESS_TOKEN: z.string().optional(),
    AMAZON_SP_API_REGION: z.string().default("us-east-1"),
    AMAZON_LWA_CLIENT_ID: z.string().optional(),
    AMAZON_LWA_CLIENT_SECRET: z.string().optional(),
    ML_SERVICE_URL: z.string().url().optional(),
    ML_SERVICE_API_KEY: z.string().optional(),
    SENTRY_DSN: z.string().url().optional(),
    RESEND_API_KEY: z.string().optional(),
    RESEND_FROM_EMAIL: z.string().email().optional(),
    UPSTASH_REDIS_URL: z.string().url().optional(),
    UPSTASH_REDIS_TOKEN: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
    NEXT_PUBLIC_ENABLE_ML_FORECASTING: z
      .enum(["true", "false"])
      .default("false")
      .transform((val) => val === "true"),
    NEXT_PUBLIC_SENTRY_DSN: z.string().url().optional(),
  },
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    REDIS_URL: process.env.REDIS_URL,
    CREDENTIALS_ENCRYPTION_KEY: process.env.CREDENTIALS_ENCRYPTION_KEY,
    CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
    CLERK_WEBHOOK_SECRET: process.env.CLERK_WEBHOOK_SECRET,
    INNGEST_EVENT_KEY: process.env.INNGEST_EVENT_KEY,
    INNGEST_SIGNING_KEY: process.env.INNGEST_SIGNING_KEY,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    FYND_API_URL: process.env.FYND_API_URL,
    FYND_PROD_URL: process.env.FYND_PROD_URL,
    FYND_WEBHOOK_SECRET: process.env.FYND_WEBHOOK_SECRET,
    SANDBOX_BASE_URL: process.env.SANDBOX_BASE_URL,
    SANDBOX_ACCESS_TOKEN: process.env.SANDBOX_ACCESS_TOKEN,
    AMAZON_SP_API_REGION: process.env.AMAZON_SP_API_REGION,
    AMAZON_LWA_CLIENT_ID: process.env.AMAZON_LWA_CLIENT_ID,
    AMAZON_LWA_CLIENT_SECRET: process.env.AMAZON_LWA_CLIENT_SECRET,
    ML_SERVICE_URL: process.env.ML_SERVICE_URL,
    ML_SERVICE_API_KEY: process.env.ML_SERVICE_API_KEY,
    NEXT_PUBLIC_ENABLE_ML_FORECASTING: process.env.NEXT_PUBLIC_ENABLE_ML_FORECASTING,
    SENTRY_DSN: process.env.SENTRY_DSN,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    UPSTASH_REDIS_URL: process.env.UPSTASH_REDIS_URL,
    UPSTASH_REDIS_TOKEN: process.env.UPSTASH_REDIS_TOKEN,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
