import { demandRouter } from "./routers/demand";
import { forecastRouter } from "./routers/forecast";
import { integrationRouter } from "./routers/integration";
import { inventoryRouter } from "./routers/inventory";
import { orderRouter } from "./routers/order";
import { purchaseOrderRouter } from "./routers/purchase-order";
import { skuImportRouter } from "./routers/sku-import";
import { skuRouter } from "./routers/sku";
import { vendorRouter } from "./routers/vendor";
import { router } from "./trpc";

export const appRouter = router({
  integration: integrationRouter,
  inventory: inventoryRouter,
  order: orderRouter,
  demand: demandRouter,
  forecast: forecastRouter,
  vendor: vendorRouter,
  purchaseOrder: purchaseOrderRouter,
  sku: skuRouter,
  skuImport: skuImportRouter,
});

export type AppRouter = typeof appRouter;
