import { NextResponse } from "next/server";
import { env } from "@/env.mjs";
import { createHmac, timingSafeEqual } from "crypto";
import { slidingWindowRateLimit, logger } from "utils";

/**
 * Fynd Konnect order webhook endpoint.
 * - Redis-backed sliding-window rate limiting per IP (falls back to allow-all if Redis unavailable)
 * - HMAC-SHA256 signature verification
 */

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;

function verifySignature(
  rawBody: Buffer,
  signatureHeader: string,
  secret: string
): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signatureHeader, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, receivedBuf);
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  const allowed = await slidingWindowRateLimit(
    `ratelimit:fynd-webhook:${ip}`,
    MAX_REQUESTS_PER_WINDOW,
    WINDOW_MS
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429 }
    );
  }

  const signatureHeader = request.headers.get("x-fynd-signature") ?? "";
  const secret = env.FYND_WEBHOOK_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "Fynd webhook secret not configured" },
      { status: 500 }
    );
  }

  if (!signatureHeader) {
    return NextResponse.json(
      { error: "Missing Fynd webhook signature" },
      { status: 400 }
    );
  }

  // Read raw body for HMAC verification, then parse JSON from the same buffer
  const rawBody = Buffer.from(await request.arrayBuffer());

  if (!verifySignature(rawBody, signatureHeader, secret)) {
    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 401 }
    );
  }

  const payload = (() => {
    try {
      return JSON.parse(rawBody.toString("utf8")) as Record<string, unknown>;
    } catch {
      return null;
    }
  })();

  if (!payload) {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  logger.info({ event: payload.event }, "Fynd webhook received");

  // Acknowledge receipt; normalization into internal orders will reuse
  // the same mapping logic as syncOrders via Inngest events (Phase 5.4).

  return NextResponse.json({ received: true }, { status: 200 });
}
