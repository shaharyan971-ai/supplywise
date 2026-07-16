import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  FyndClient,
  FyndRateLimitError,
  InMemoryRateLimiter,
} from "./fynd-client";

describe("InMemoryRateLimiter", () => {
  it("allows requests under limit", async () => {
    const limiter = new InMemoryRateLimiter();
    const key = "test";
    expect(await limiter.checkLimit(key, 5)).toBe(true);
    expect(await limiter.checkLimit(key, 5)).toBe(true);
  });

  it("blocks when limit exceeded", async () => {
    const limiter = new InMemoryRateLimiter();
    const key = "test2";
    for (let i = 0; i < 3; i++) {
      await limiter.checkLimit(key, 3);
    }
    expect(await limiter.checkLimit(key, 3)).toBe(false);
  });

  it("returns retry after in ms", () => {
    const limiter = new InMemoryRateLimiter();
    expect(limiter.getRetryAfterMs()).toBe(60_000);
  });
});

describe("FyndClient retry logic", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retries on 429 with exponential backoff", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        status: 429,
        headers: new Headers({ "Retry-After": "1" }),
        json: () => Promise.resolve({}),
        ok: false,
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: () => Promise.resolve({ data: "ok" }),
      });

    vi.stubGlobal("fetch", fetchMock);

    const client = new FyndClient({
      baseUrl: "https://test.fynd.com",
      accessToken: "token",
      maxRequestsPerMinute: 100,
    });

    const result = await client.request("/test");
    expect(result).toEqual({ data: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws FyndRateLimitError when retries exhausted", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 429,
      headers: new Headers({ "Retry-After": "1" }),
      json: () => Promise.resolve({}),
      ok: false,
    });

    vi.stubGlobal("fetch", fetchMock);

    const client = new FyndClient({
      baseUrl: "https://test.fynd.com",
      accessToken: "token",
      maxRequestsPerMinute: 100,
    });

    await expect(client.request("/test")).rejects.toThrow(FyndRateLimitError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("sends x-access-token header", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({}),
    });

    vi.stubGlobal("fetch", fetchMock);

    const client = new FyndClient({
      baseUrl: "https://test.fynd.com",
      accessToken: "secret-token",
    });

    await client.request("/test");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://test.fynd.com/test",
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-access-token": "secret-token",
        }),
      })
    );
  });
});

describe("FyndClient inventory", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("getInventory calls correct endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({ data: [], items: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new FyndClient({
      baseUrl: "https://api.fynd.com",
      accessToken: "token",
    });
    await client.getInventory();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.fynd.com/ims/v3/inventory",
      expect.any(Object)
    );
  });

  it("getListings calls correct endpoint with optional params", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: () => Promise.resolve({ items: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new FyndClient({
      baseUrl: "https://api.fynd.com",
      accessToken: "token",
    });
    await client.getListings({ page_no: 1, page_size: 50 });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/ims/v3/listings"),
      expect.any(Object)
    );
    expect(fetchMock.mock.calls[0]?.[0]).toContain("page_no=1");
    expect(fetchMock.mock.calls[0]?.[0]).toContain("page_size=50");
  });
});
