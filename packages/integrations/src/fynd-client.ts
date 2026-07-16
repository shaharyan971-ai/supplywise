import { Redis } from "@upstash/redis";

/**
 * Fynd OMS API Client
 * - Auth via x-access-token header (Fynd Konnect docs)
 * - Rate limiting (in-memory when Redis unavailable)
 * - Exponential backoff (3 attempts)
 * - 429 handling with retry
 */

// ─── Konnect v3 Type Definitions ─────────────────────────────────────────────
// Defined inline to keep this package self-contained (no cross-package imports).

/** PUT /ims/v3/price — price update payload per SKU + location */
export interface FyndPriceUpdateItem {
  location_id: string;
  sku: string;
  esp: number;
  mrp: number;
  currency?: string;
}

/** PUT /ims/v3/inventory — inventory quantity push per SKU + location */
export interface FyndInventoryUpdateItem {
  sku: string;
  quantity: number;
  location_id: string;
}

/** Single order-item bag reference used in cancel/confirm requests */
export interface FyndOrderItemRef {
  orderItemId: string;
  quantity?: number;
  storeReassignment?: boolean;
  reasonCode?: string;
}

/** Body item for POST /oms/v3/shipment/cancel */
export interface FyndCancelOrderItem {
  orderId: string;
  orderItems: FyndOrderItemRef[];
}

/** Body item for POST /oms/v3/shipment/confirm */
export interface FyndConfirmOrderItem {
  orderId: string;
  orderItems: Array<{ orderItemId: string; quantity?: number }>;
  meta?: {
    dpName?: string;
    awbNumber?: string;
    tracking_url?: string;
    promisedDeliveryDate?: string;
    estimatedDeliveryDate?: string;
  };
}

/** Body item for POST /oms/v3/shipment/invoiceUpdate */
export interface FyndInvoiceUpdateItem {
  orderId: string;
  invoiceNumber: string;
  invoiceType: string;
  invoiceQrCode?: string;
  irnNumber?: string;
  signedInvoice?: string;
  ackNumber?: string;
  ackDate?: string;
  orderItems?: Array<{
    orderItemId: string;
    quantity?: string | number;
    imeiSerialNumber?: string[];
  }>;
  packages?: Array<{
    packageId: string;
    packageLengthCm?: string | number;
    packageWidthCm?: string | number;
    packageHeightCm?: string | number;
    packageWeightGms?: string | number;
  }>;
}

/** Body item for PUT /oms/v3/shipment/awb */
export interface FyndAwbUpdateItem {
  awbNumber: string;
  courierName: string;
  orderId: string;
  isSelfShip?: boolean;
  autoDispatch: boolean;
}

/** Query params for GET /oms/v3/shipment/history */
export interface FyndShipmentHistoryParams {
  dateFrom?: string;
  dateTo?: string;
  orderStatus?: string;
  pageNumber?: number;
  pageSize?: number;
  locationCode?: string;
}

/** Print size for GET /oms/v3/shipment/invoice and /labels */
export type FyndPrintSize = "a4" | "a6" | "pos";

const MAX_RETRY_ATTEMPTS = 3;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 10000;

export interface FyndClientConfig {
  baseUrl: string;
  /**
   * Static access token for legacy integrations.
   * Prefer getAccessToken for Konnect integrations with short-lived tokens.
   */
  accessToken?: string;
  /**
   * Lazy token resolver used for Konnect location-level auth.
   * When provided, this takes precedence over the static accessToken.
   */
  getAccessToken?: () => Promise<string> | string;
  /** Optional: max requests per minute for rate limit tracking */
  maxRequestsPerMinute?: number;
  // FIX 2: Redis rate limiter
  redis?: Redis;
}

export interface FyndRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  searchParams?: Record<string, string>;
}

export class FyndApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown
  ) {
    super(message);
    this.name = "FyndApiError";
  }
}

export class FyndRateLimitError extends FyndApiError {
  constructor(
    message: string,
    public readonly retryAfter?: number,
    body?: unknown
  ) {
    super(message, 429, body);
    this.name = "FyndRateLimitError";
  }
}

/** In-memory rate limiter - tracks requests per minute per key */
export class InMemoryRateLimiter {
  private readonly requests: Map<string, number[]> = new Map();
  private readonly ttlMs = 60_000;

  async checkLimit(key: string, maxPerMinute: number): Promise<boolean> {
    const now = Date.now();
    const timestamps = this.requests.get(key) ?? [];
    const recent = timestamps.filter((t) => now - t < this.ttlMs);
    if (recent.length >= maxPerMinute) {
      return false;
    }
    recent.push(now);
    this.requests.set(key, recent);
    return true;
  }

  async recordRequest(key: string): Promise<void> {
    const now = Date.now();
    const timestamps = this.requests.get(key) ?? [];
    const recent = timestamps.filter((t) => now - t < this.ttlMs);
    recent.push(now);
    this.requests.set(key, recent);
  }

  getRetryAfterMs(): number {
    return 60_000; // 1 minute when rate limited
  }
}

// FIX 2: Redis rate limiter
export class RedisRateLimiter {
  constructor(private readonly redis: Redis) {}

  async checkLimit(key: string, maxPerMinute: number): Promise<boolean> {
    const now = Date.now();
    const clearBefore = now - 60_000;
    const redisKey = `ratelimit:${key}`;

    try {
      const p = this.redis.pipeline();
      p.zremrangebyscore(redisKey, 0, clearBefore);
      p.zcard(redisKey);
      const results = await p.exec();
      const count = Number(results[1] ?? 0);

      if (count >= maxPerMinute) {
        return false;
      }
      return true;
    } catch (err) {
      console.error("Redis rate limiter check error:", err);
      // Fallback: fail open if Redis is down
      return true;
    }
  }

  async recordRequest(key: string): Promise<void> {
    const now = Date.now();
    const redisKey = `ratelimit:${key}`;
    const member = `${now}-${Math.random().toString(36).substring(2, 8)}`;
    try {
      const p = this.redis.pipeline();
      p.zadd(redisKey, { score: now, member });
      p.expire(redisKey, 61);
      await p.exec();
    } catch (err) {
      console.error("Redis rate limiter record error:", err);
    }
  }

  getRetryAfterMs(): number {
    return 60_000; // 1 minute when rate limited
  }
}

interface KonnectTokenResponse {
  access_token?: string;
  token?: string;
  accessToken?: string;
  expires_in?: number;
  expiresAt?: number | string;
  [key: string]: unknown;
}

type KonnectTokenCacheKey = string;

const konnectTokenCache: Map<
  KonnectTokenCacheKey,
  { accessToken: string; expiresAt: number }
> = new Map();

function buildKonnectTokenCacheKey(baseUrl: string, username: string): string {
  return `${baseUrl}::${username}`;
}

/**
 * Fetches and caches a short-lived Konnect access token using location-level credentials.
 * This helper is intentionally stateless with respect to the application and only
 * maintains an in-memory cache within the current process.
 */
export async function getKonnectAccessToken(params: {
  baseUrl: string;
  username: string;
  password: string;
}): Promise<{ accessToken: string; expiresAt: number }> {
  const { baseUrl, username, password } = params;
  const cacheKey = buildKonnectTokenCacheKey(baseUrl, username);
  const now = Date.now();
  const safetyWindowMs = 60_000; // refresh 1 minute before expiry

  const cached = konnectTokenCache.get(cacheKey);
  if (cached && cached.expiresAt - safetyWindowMs > now) {
    return cached;
  }

  // Konnect v3 docs: GET /aggregator/v1/token?username=&password=
  // We try GET with query params first (per Postman collection), then fall back to POST JSON.
  const url = new URL("/aggregator/v1/token", baseUrl.replace(/\/$/, ""));
  url.searchParams.set("username", username);
  url.searchParams.set("password", password);

  let response = await fetch(url.toString(), { method: "GET" });

  if (!response.ok && response.status === 405) {
    // Server does not accept GET — fall back to POST with JSON body
    const postUrl = new URL("/aggregator/v1/token", baseUrl.replace(/\/$/, ""));
    response = await fetch(postUrl.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
  }

  if (!response.ok) {
    let body: unknown = {};
    try {
      body = await response.json();
    } catch {
      // ignore
    }
    throw new FyndApiError(
      `Konnect token error: ${response.status} ${response.statusText}`,
      response.status,
      body
    );
  }

  const body = (await response.json()) as KonnectTokenResponse;
  const rawToken =
    body.access_token ?? body.token ?? body.accessToken ?? undefined;
  if (!rawToken || typeof rawToken !== "string") {
    throw new FyndApiError(
      "Konnect token response did not include an access token",
      500,
      body
    );
  }

  let expiresAt: number;
  if (typeof body.expiresAt === "number") {
    expiresAt = body.expiresAt;
  } else if (typeof body.expiresAt === "string") {
    const ts = Date.parse(body.expiresAt);
    expiresAt = Number.isNaN(ts) ? now + 10 * 60_000 : ts;
  } else if (typeof body.expires_in === "number") {
    expiresAt = now + body.expires_in * 1000;
  } else {
    // default TTL: 10 minutes
    expiresAt = now + 10 * 60_000;
  }

  const tokenRecord = { accessToken: rawToken, expiresAt };
  konnectTokenCache.set(cacheKey, tokenRecord);
  return tokenRecord;
}

export function evictKonnectToken(baseUrl: string, username?: string): void {
  const prefix = username ? `${baseUrl}::${username}` : baseUrl;
  for (const key of konnectTokenCache.keys()) {
    if (key === prefix || key.startsWith(`${prefix}::`) || (username && key === `${baseUrl}::${username}`)) {
      konnectTokenCache.delete(key);
    }
  }
}


export class FyndClient {
  private readonly config: FyndClientConfig;
  private readonly rateLimiter: InMemoryRateLimiter | RedisRateLimiter;

  constructor(config: FyndClientConfig) {
    this.config = config;
    // FIX 2: Redis rate limiter
    if (config.redis) {
      this.rateLimiter = new RedisRateLimiter(config.redis);
    } else {
      this.rateLimiter = new InMemoryRateLimiter();
    }
  }

  private get baseUrl(): string {
    return this.config.baseUrl.replace(/\/$/, "");
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async resolveAccessToken(): Promise<string> {
    if (this.config.getAccessToken) {
      const token = await this.config.getAccessToken();
      if (!token) {
        throw new FyndApiError("Fynd access token resolver returned empty token", 401);
      }
      return token;
    }
    if (!this.config.accessToken) {
      throw new FyndApiError("Fynd access token not configured", 401);
    }
    return this.config.accessToken;
  }

  private async checkRateLimit(): Promise<void> {
    const maxRpm = this.config.maxRequestsPerMinute ?? 60;
    // FIX 2: Redis rate limiter - use baseUrl as key identifier
    const key = this.baseUrl;
    let allowed = await this.rateLimiter.checkLimit(key, maxRpm);
    while (!allowed) {
      const retryAfter = this.rateLimiter.getRetryAfterMs();
      await this.sleep(Math.min(retryAfter, 2000));
      allowed = await this.rateLimiter.checkLimit(key, maxRpm);
    }
  }

  async request<T>(
    path: string,
    options: FyndRequestOptions = {}
  ): Promise<T> {
    const { method = "GET", body, searchParams } = options;

    await this.checkRateLimit();

    let accessToken = await this.resolveAccessToken();

    const url = new URL(path.startsWith("http") ? path : `${this.baseUrl}${path}`);
    if (searchParams) {
      Object.entries(searchParams).forEach(([k, v]) =>
        url.searchParams.set(k, v)
      );
    }

    let lastError: Error | null = null;
    let backoffMs = INITIAL_BACKOFF_MS;
    const maxAttempts = 4; // 1 initial + 3 retries for 503

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(url.toString(), {
          method,
          headers: {
            "Content-Type": "application/json",
            "x-access-token": accessToken,
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });

        await this.rateLimiter.recordRequest(this.baseUrl);

        // FIX 1: Evict stale token on 401
        if (response.status === 401) {
          for (const key of konnectTokenCache.keys()) {
            if (key === this.baseUrl || key.startsWith(`${this.baseUrl}::`)) {
              konnectTokenCache.delete(key);
            }
          }
          const freshToken = await this.resolveAccessToken();
          this.config.accessToken = freshToken;
          accessToken = freshToken;

          const retryController = new AbortController();
          const retryTimeoutId = setTimeout(() => retryController.abort(), 15000);
          try {
            const retryResponse = await fetch(url.toString(), {
              method,
              headers: {
                "Content-Type": "application/json",
                "x-access-token": freshToken,
              },
              body: body ? JSON.stringify(body) : undefined,
              signal: retryController.signal,
            });

            if (!retryResponse.ok) {
              const retryErrorBody = await retryResponse.json().catch(() => ({}));
              console.error(`[FyndClient] API request failed after 401 retry. Endpoint: ${method} ${url.pathname}${url.search}. Status: ${retryResponse.status}`);
              throw new FyndApiError(
                "Unauthorized after retry",
                401,
                retryErrorBody
              );
            }

            await this.rateLimiter.recordRequest(this.baseUrl);
            const retryData = (await retryResponse.json()) as T;
            return retryData;
          } finally {
            clearTimeout(retryTimeoutId);
          }
        }

        if (response.status === 429) {
          const retryAfter =
            parseInt(response.headers.get("Retry-After") ?? "60", 10) * 1000;
          throw new FyndRateLimitError(
            "Fynd API rate limit (429)",
            retryAfter,
            await response.json().catch(() => ({}))
          );
        }

        if (response.status === 503) {
          const errorBody = await response.json().catch(() => ({}));
          console.error(`[FyndClient] API request failed. Endpoint: ${method} ${url.pathname}${url.search}. Status: 503`);
          throw new FyndApiError(
            "Fynd server is temporarily unavailable. Retrying in 30 seconds...",
            503,
            errorBody
          );
        }

        if (!response.ok) {
          const errorBody = await response.json().catch(() => ({}));
          console.error(`[FyndClient] API request failed. Endpoint: ${method} ${url.pathname}${url.search}. Status: ${response.status}`);
          throw new FyndApiError(
            `Fynd API error: ${response.status} ${response.statusText}`,
            response.status,
            errorBody
          );
        }

        const data = (await response.json()) as T;
        return data;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          console.error(`[FyndClient] Request timed out. Endpoint: ${method} ${url.pathname}${url.search}`);
          lastError = new Error(`Fynd API request timed out (15s exceeded) on ${method} ${url.pathname}`);
        } else {
          console.error(`[FyndClient] Request error. Endpoint: ${method} ${url.pathname}${url.search}. Error: ${err instanceof Error ? err.message : err}`);
          lastError = err instanceof Error ? err : new Error(String(err));
        }

        if (err instanceof FyndRateLimitError && err.retryAfter) {
          await this.sleep(err.retryAfter);
        } else if (err instanceof FyndApiError && err.status === 503) {
          if (attempt < 3) { // 3 retries max
            console.log(`[FyndClient] Retrying endpoint ${method} ${url.pathname} in 30 seconds due to 503... (attempt ${attempt + 1}/3)`);
            await this.sleep(30000);
          } else {
            throw lastError;
          }
        } else if (attempt < MAX_RETRY_ATTEMPTS - 1) {
          await this.sleep(backoffMs);
          backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        } else {
          throw lastError;
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw lastError ?? new Error("Unexpected error in Fynd client");
  }

  /**
   * Fetch orders from Fynd OMS.
   * Fynd API requires either orderId OR orderStatus. Without orderStatus, the API returns 500.
   * Date format: dd-mm-yyyy for orderDateFrom/orderDateTo.
   */
  async getShipments(params?: {
    orderId?: string;
    orderStatus?: string;
    orderDateFrom?: string;
    orderDateTo?: string;
    pageNumber?: number;
    pageSize?: number;
    locationCode?: string;
    orderingChannel?: string;
  }): Promise<unknown> {
    const searchParams: Record<string, string> = {};
    if (params?.orderId) searchParams.orderId = params.orderId;
    if (params?.orderStatus) searchParams.orderStatus = params.orderStatus;
    if (params?.orderDateFrom) searchParams.orderDateFrom = params.orderDateFrom;
    if (params?.orderDateTo) searchParams.orderDateTo = params.orderDateTo;
    if (params?.pageNumber != null)
      searchParams.pageNumber = String(params.pageNumber);
    if (params?.pageSize != null) searchParams.pageSize = String(params.pageSize);
    if (params?.locationCode) searchParams.locationCode = params.locationCode;
    if (params?.orderingChannel)
      searchParams.orderingChannel = params.orderingChannel;
    return this.request("/oms/v3/shipment", {
      method: "GET",
      searchParams: Object.keys(searchParams).length ? searchParams : undefined,
    });
  }

  async getInventory(params?: Record<string, string>): Promise<unknown> {
    return this.request("/ims/v3/inventory", {
      method: "GET",
      searchParams: params,
    });
  }

  /** Fynd product listings - may include inventory; use as fallback if getInventory returns empty */
  async getListings(params?: {
    page_no?: number;
    page_size?: number;
    sku?: string;
  }): Promise<unknown> {
    const searchParams: Record<string, string> = {};
    if (params?.page_no != null) searchParams.page_no = String(params.page_no);
    if (params?.page_size != null) searchParams.page_size = String(params.page_size);
    if (params?.sku) searchParams.sku = params.sku;
    return this.request("/ims/v3/listings", {
      method: "GET",
      searchParams: Object.keys(searchParams).length ? searchParams : undefined,
    });
  }

  async updateInventory(params: {
    body: unknown;
  }): Promise<unknown> {
    return this.request("/ims/v3/inventory", {
      method: "PUT",
      body: params.body,
    });
  }

  // ─── IMS v3 ─────────────────────────────────────────────────────────────────

  /** GET /ims/v3/listings/count — returns total number of listed SKUs */
  async getListingsCount(): Promise<unknown> {
    return this.request("/ims/v3/listings/count", { method: "GET" });
  }

  /**
   * PUT /ims/v3/price — update ESP (effective selling price) and MRP per SKU + location.
   * @param items Array of price update objects.
   */
  async updatePrice(items: FyndPriceUpdateItem[]): Promise<unknown> {
    return this.request("/ims/v3/price", { method: "PUT", body: items });
  }

  /**
   * PUT /ims/v3/inventory — push inventory quantities to Fynd.
   * @param items Array of inventory update objects.
   */
  async pushInventory(items: FyndInventoryUpdateItem[]): Promise<unknown> {
    return this.request("/ims/v3/inventory", { method: "PUT", body: items });
  }

  // ─── OMS v3 ─────────────────────────────────────────────────────────────────

  /**
   * GET /oms/v3/shipment/history — fetches historical orders using low-level bag statuses.
   * Useful for syncing processed/invoiced orders not returned by the standard shipment endpoint.
   */
  async getShipmentHistory(params?: FyndShipmentHistoryParams): Promise<unknown> {
    const searchParams: Record<string, string> = {};
    if (params?.dateFrom) searchParams.dateFrom = params.dateFrom;
    if (params?.dateTo) searchParams.dateTo = params.dateTo;
    if (params?.orderStatus) searchParams.orderStatus = params.orderStatus;
    if (params?.pageNumber != null) searchParams.pageNumber = String(params.pageNumber);
    if (params?.pageSize != null) searchParams.pageSize = String(params.pageSize);
    if (params?.locationCode) searchParams.locationCode = params.locationCode;
    return this.request("/oms/v3/shipment/history", {
      method: "GET",
      searchParams: Object.keys(searchParams).length ? searchParams : undefined,
    });
  }

  /**
   * GET /oms/v3/shipment/info?orderId= — returns full detail for one or more shipments.
   */
  async getShipmentInfo(orderId: string): Promise<unknown> {
    return this.request("/oms/v3/shipment/info", {
      method: "GET",
      searchParams: { orderId },
    });
  }

  /**
   * POST /oms/v3/shipment/cancel — cancel one or more shipment bags.
   */
  async cancelShipment(items: FyndCancelOrderItem[]): Promise<unknown> {
    return this.request("/oms/v3/shipment/cancel", { method: "POST", body: items });
  }

  /**
   * POST /oms/v3/shipment/confirm — confirm shipment bags (moves to bag_confirmed state).
   */
  async confirmShipment(items: FyndConfirmOrderItem[]): Promise<unknown> {
    return this.request("/oms/v3/shipment/confirm", { method: "POST", body: items });
  }

  /**
   * POST /oms/v3/shipment/invoiceUpdate — attach an invoice number to an order.
   */
  async updateInvoice(items: FyndInvoiceUpdateItem[]): Promise<unknown> {
    return this.request("/oms/v3/shipment/invoiceUpdate", { method: "POST", body: items });
  }

  /**
   * PUT /oms/v3/shipment/awb — assign AWB number and courier for self-ship orders.
   */
  async updateAwb(items: FyndAwbUpdateItem[]): Promise<unknown> {
    return this.request("/oms/v3/shipment/awb", { method: "PUT", body: items });
  }

  /**
   * POST /oms/v3/shipment/courierDetails — retrieve courier + AWB info for orders.
   */
  async getCourierDetails(orderIds: string[]): Promise<unknown> {
    const body = orderIds.map((orderId) => ({ orderId }));
    return this.request("/oms/v3/shipment/courierDetails", { method: "POST", body });
  }

  /**
   * POST /oms/v3/shipment/pack — mark order(s) as packed.
   */
  async packShipment(orderIds: string[]): Promise<unknown> {
    const body = orderIds.map((orderId) => ({ orderId }));
    return this.request("/oms/v3/shipment/pack", { method: "POST", body });
  }

  /**
   * POST /oms/v3/shipment/invoice — generate customer invoice PDF.
   * @param orderIds Array of order IDs.
   * @param printSize Optional print size: "a4" | "a6" | "pos".
   */
  async getShipmentInvoice(
    orderIds: string[],
    printSize?: FyndPrintSize
  ): Promise<unknown> {
    const body = orderIds.map((orderId) => ({ orderId }));
    const searchParams: Record<string, string> = {};
    if (printSize) searchParams.printSize = printSize;
    return this.request("/oms/v3/shipment/invoice", {
      method: "POST",
      body,
      searchParams: Object.keys(searchParams).length ? searchParams : undefined,
    });
  }

  /**
   * POST /oms/v3/shipment/labels — generate shipping labels PDF.
   * @param orderIds Array of order IDs.
   * @param printSize Optional print size: "a4" | "a6" | "pos".
   */
  async getShippingLabels(
    orderIds: string[],
    printSize?: FyndPrintSize
  ): Promise<unknown> {
    const body = orderIds.map((orderId) => ({ orderId }));
    const searchParams: Record<string, string> = {};
    if (printSize) searchParams.printSize = printSize;
    return this.request("/oms/v3/shipment/labels", {
      method: "POST",
      body,
      searchParams: Object.keys(searchParams).length ? searchParams : undefined,
    });
  }

  /**
   * POST /oms/v3/shipment/dispatch — dispatch order(s) from fulfillment center.
   */
  async dispatchShipment(orderIds: string[]): Promise<unknown> {
    const body = orderIds.map((orderId) => ({ orderId }));
    return this.request("/oms/v3/shipment/dispatch", { method: "POST", body });
  }
}
