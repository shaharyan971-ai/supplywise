#!/usr/bin/env node
/**
 * Seed Fynd Konnect sandbox with test products and inventory.
 *
 * Usage:
 *   FYND_API_URL="https://fyndkonnect.konnect.uat.fyndx1.de" \
 *   FYND_KONNECT_USERNAME="your_username" \
 *   FYND_KONNECT_PASSWORD="your_password" \
 *   pnpm exec tsx scripts/seed-fynd-sandbox.ts
 *
 * Prerequisites: Your Fynd Konnect account must have departments, categories,
 * brands, templates, tax rules, and HS codes configured. If the account is
 * empty, product creation will fail.
 */

const BASE_URL =
  process.env.FYND_API_URL ?? "https://fyndkonnect.konnect.uat.fyndx1.de";
const USERNAME = process.env.FYND_KONNECT_USERNAME;
const PASSWORD = process.env.FYND_KONNECT_PASSWORD;

interface TokenResponse {
  access_token?: string;
  token?: string;
  accessToken?: string;
}

async function getToken(): Promise<string> {
  if (!USERNAME || !PASSWORD) {
    throw new Error(
      "Set FYND_KONNECT_USERNAME and FYND_KONNECT_PASSWORD environment variables"
    );
  }
  const url = new URL("/aggregator/v1/token", BASE_URL.replace(/\/$/, ""));
  url.searchParams.set("username", USERNAME);
  url.searchParams.set("password", PASSWORD);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Token error ${res.status}: ${body}`);
  }

  const data = (await res.json()) as TokenResponse;
  const token =
    data.access_token ?? data.token ?? data.accessToken ?? undefined;
  if (!token) {
    throw new Error("Token response missing access_token");
  }
  return token;
}

async function apiGet<T>(
  token: string,
  path: string,
  params?: Record<string, string>
): Promise<T> {
  const url = new URL(path, BASE_URL.replace(/\/$/, ""));
  if (params) {
    Object.entries(params).forEach(([k, v]) =>
      url.searchParams.set(k, String(v))
    );
  }
  const res = await fetch(url.toString(), {
    headers: {
      "Content-Type": "application/json",
      "x-access-token": token,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${path} ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

async function apiPut(
  token: string,
  path: string,
  body: unknown
): Promise<unknown> {
  const url = new URL(path, BASE_URL.replace(/\/$/, ""));
  const res = await fetch(url.toString(), {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "x-access-token": token,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`API ${path} ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function apiPost(
  token: string,
  path: string,
  body: unknown
): Promise<unknown> {
  const url = new URL(path, BASE_URL.replace(/\/$/, ""));
  const res = await fetch(url.toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-access-token": token,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`API ${path} ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function main(): Promise<void> {
  console.log("Fynd Sandbox Seed Script");
  console.log("Base URL:", BASE_URL);
  console.log("");

  const token = await getToken();
  console.log("✓ Token obtained");

  // Fetch metadata
  const deptRes = await apiGet<{ items?: Array<{ id: number; name: string; slug: string }> }>(
    token,
    "/v3/catalog/departments",
    { page_size: "10" }
  );
  const departments = deptRes?.items ?? [];
  console.log(`  Departments: ${departments.length}`);

  const brandRes = await apiGet<{
    items?: Array<{ brand_id: number; brand_name: string; slug_key: string }>;
  }>(token, "/v3/catalog/company-brand", { page_size: "10" });
  const brands = brandRes?.items ?? [];
  console.log(`  Brands: ${brands.length}`);

  const categoryRes = await apiGet<{
    items?: Array<{ id: number; name: string; slug: string; level: number }>;
  }>(token, "/v3/catalog/category", { page_size: "50", level: "3" });
  const categories = (categoryRes?.items ?? []).filter((c) => c.level === 3);
  console.log(`  L3 Categories: ${categories.length}`);

  const templateRes = await apiGet<{
    items?: Array<{ id: string; name: string; slug: string; department: string }>;
  }>(token, "/v3/catalog/product/template", { page_size: "10" });
  const templates = templateRes?.items ?? [];
  console.log(`  Templates: ${templates.length}`);

  const taxRes = await apiGet<{ items?: Array<{ id: string; name: string }> }>(
    token,
    "/v3/catalog/taxes/rules",
    { page_size: "5", status: "ACTIVE" }
  );
  const taxRules = taxRes?.items ?? [];
  console.log(`  Tax rules: ${taxRules.length}`);

  const hsRes = await apiGet<{ items?: Array<{ id: string; code: string }> }>(
    token,
    "/v3/catalog/taxes/hscodes",
    { page_size: "5" }
  );
  const hsCodes = hsRes?.items ?? [];
  console.log(`  HS codes: ${hsCodes.length}`);

  if (
    departments.length === 0 ||
    brands.length === 0 ||
    categories.length === 0 ||
    templates.length === 0 ||
    taxRules.length === 0 ||
    hsCodes.length === 0
  ) {
    console.log("");
    console.log(
      "Missing metadata. Your Fynd Konnect account needs departments, brands,"
    );
    console.log(
      "categories, templates, tax rules, and HS codes configured before"
    );
    console.log("creating products. Contact Fynd support or use the dashboard.");
    return;
  }

  const dept = departments[0];
  const brand = brands[0];
  const category = categories[0];
  const template = templates.find((t) => t.department === dept.slug) ?? templates[0];
  const taxRule = taxRules[0];
  const hsCode = hsCodes[0];

  // Fetch attributes for L3 category
  let attributes: Record<string, unknown> = {};
  try {
    const attrRes = await apiGet<{ items?: Array<{ code: string; required: boolean }> }>(
      token,
      "/v3/catalog/product-attributes",
      { category: category.name }
    );
    const attrItems = attrRes?.items ?? [];
    for (const a of attrItems) {
      if (a.required) {
        attributes[a.code] = "";
      }
    }
  } catch {
    // Attributes may not be required for all templates
  }

  const itemCode = `SUPPLYWISE-TEST-${Date.now()}`;
  const slug = `supplywise-test-${Date.now()}`;

  const productPayload = {
    template: template.slug,
    products: [
      {
        item_type: "standard",
        name: "SupplyWise Test Product",
        slug,
        departments: [dept.id],
        category: category.name,
        brand: brand.brand_name,
        brand_uid: brand.brand_id,
        item_code: itemCode,
        country_of_origin: "India",
        tax_identifier: { tax_rule_id: String(taxRule.id) },
        hs_code: String(hsCode.code),
        is_dependent: false,
        sizes: [
          {
            primary_identifier: itemCode,
            size: "Default",
            price: 999,
            price_effective: 899,
            item_length: 20,
            item_width: 15,
            item_height: 10,
            item_weight: 500,
            track_inventory: true,
            identifiers: [
              {
                gtin_value: itemCode,
                gtin_type: "SKU",
                primary: true,
              },
            ],
          },
        ],
        trader: [
          {
            type: "Manufacturer",
            name: "SupplyWise Test",
            address: ["Test Address"],
          },
        ],
        attributes,
      },
    ],
  };

  console.log("");
  console.log("Creating test product...");
  try {
    const createRes = (await apiPost(token, "/v3/catalog/product", productPayload)) as {
      trace_id?: string;
      success?: number;
      failed?: number;
      errors?: unknown;
    };
    console.log("  Product create response:", JSON.stringify(createRes, null, 2));

    if (createRes.trace_id) {
      console.log("  Product creation is async. Check status via GET /v3/catalog/status?trace_id=" + createRes.trace_id);
    }
  } catch (err) {
    console.error("  Product creation failed:", err);
    return;
  }

  // Try to update inventory - the SKU might be itemCode or slug
  const locationId = "default"; // or fetch from locations API
  console.log("");
  console.log("Updating inventory...");

  const inventoryPayload = [
    { location_id: locationId, sku: itemCode, quantity: 50 },
    { location_id: locationId, sku: slug, quantity: 50 },
  ];

  try {
    const invRes = (await apiPut(token, "/ims/v3/inventory", inventoryPayload)) as {
      data?: { success_count?: number; failed_count?: number; errors?: Array<{ message?: string }> };
    };
    console.log("  Inventory response:", JSON.stringify(invRes, null, 2));
    const failedCount = invRes?.data?.failed_count ?? 0;
    if (failedCount > 0) {
      const msg = invRes?.data?.errors?.[0]?.message ?? "";
      if (msg.includes("authorisized") || msg.includes("authorized")) {
        console.log("  Note: Inventory update requires store/location permission. Run Sync Inventory in SupplyWise instead.");
      } else {
        console.log("  Wait 2–5 min for product processing, then run Sync Inventory in SupplyWise.");
      }
    }
  } catch (err) {
    console.error("  Inventory update failed:", err);
    console.log("  Wait 2–5 min for product processing, then run Sync Inventory in SupplyWise.");
  }

  console.log("");
  console.log("Done. Run Sync Orders and Sync Inventory in SupplyWise to pull data.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
