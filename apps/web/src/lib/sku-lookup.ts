import { db } from "@/server/db";
import { IntegrationSource, type SKU } from "@prisma/client";

interface FindSkuBySourceMappingParams {
  organizationId: string;
  source: IntegrationSource;
  externalSkuId: string;
}

export async function findSkuBySourceMapping(
  params: FindSkuBySourceMappingParams
): Promise<SKU | null> {
  const { organizationId, source, externalSkuId } = params;

  if (!externalSkuId.trim()) {
    return null;
  }

  const sourceKey =
    source === IntegrationSource.FYND_OMS
      ? "fynd"
      : source === IntegrationSource.AMAZON_SELLER
        ? "amazonSeller"
        : source === IntegrationSource.AMAZON_VENDOR
          ? "amazonVendor"
          : source === IntegrationSource.SHOPIFY
            ? "shopify"
            : source === IntegrationSource.WOOCOMMERCE
              ? "woocommerce"
              : undefined;

  if (!sourceKey) {
    return null;
  }

  const sku = await db.sKU.findFirst({
    where: {
      organizationId,
      sourceMapping: {
        path: [sourceKey],
        equals: externalSkuId,
      },
    },
  });

  return sku;
}

