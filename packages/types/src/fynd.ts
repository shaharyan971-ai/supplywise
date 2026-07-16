/** SupplyWise OrderStatus values */
export type OrderStatus =
  | "CREATED"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED";

/** SupplyWise PaymentType values */
export type PaymentType = "COD" | "PREPAID" | "CREDIT";

/** Fynd order status to SupplyWise OrderStatus mapping */
export const FYND_ORDER_STATUS_MAP: Record<string, OrderStatus> = {
  created: "CREATED",
  confirmed: "CONFIRMED",
  processing: "PROCESSING",
  shipped: "SHIPPED",
  delivered: "DELIVERED",
  cancelled: "CANCELLED",
  returned: "RETURNED",
  return_delivered: "RETURNED",
} as const;

/** Fynd payment type to SupplyWise PaymentType mapping */
export const FYND_PAYMENT_TYPE_MAP: Record<string, PaymentType> = {
  cod: "COD",
  prepaid: "PREPAID",
  credit: "CREDIT",
} as const;

export interface FyndOrderStatusMapping {
  fynd: string;
  supplywise: OrderStatus;
}

/** Fynd API shipment/order response shape (simplified) */
export interface FyndShipmentResponse {
  items?: Array<{
    id?: string;
    order_id?: string;
    shipment_id?: string;
    quantity?: number;
    price?: number;
    product?: { identifier?: string };
  }>;
  [key: string]: unknown;
}

/** Fynd API inventory item shape (GET /ims/v3/inventory or listings) */
export interface FyndInventoryItem {
  sku?: string;
  item_id?: string;
  identifier?: string;
  location_id?: string;
  quantity?: number;
  quantity_on_hand?: number;
  available?: number;
  [key: string]: unknown;
}

/** Fynd inventory response (flexible for various API response shapes) */
export interface FyndInventoryResponse {
  data?: { items?: FyndInventoryItem[] } | FyndInventoryItem[];
  items?: FyndInventoryItem[];
  [key: string]: unknown;
}

/** Fynd Konnect product listing item (GET /ims/v3/listings) */
export interface FyndListingItem {
  sku?: string;
  quantity?: number;
  location_id?: string;
  esp?: number;
  mrp?: number;
  [key: string]: unknown;
}

export interface FyndListingsResponse {
  data?: FyndListingItem[];
  items?: FyndListingItem[];
  meta?: {
    ack_id?: string;
    integrationId?: string;
    time?: number;
    status?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

// ─── Konnect v3: IMS (Inventory Management System) ───────────────────────────

/** Standard meta envelope returned by most Konnect v3 responses */
export interface FyndApiMeta {
  ack_id?: string;
  integrationId?: string;
  time?: number | string;
  status?: string;
  trace_id?: string;
  [key: string]: unknown;
}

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

/** GET /ims/v3/listings/count — response body */
export interface FyndListingsCountResponse {
  data?: { listing_count?: number };
  meta?: FyndApiMeta;
  [key: string]: unknown;
}

// ─── Konnect v3: OMS (Order Management System) ───────────────────────────────

/**
 * Standard action-response envelope returned by OMS write operations:
 * cancel, confirm, pack, dispatch, invoiceUpdate, awb
 */
export interface FyndActionResponse {
  payloadCount?: number;
  successCount?: number;
  failedCount?: number;
  status?: string;
  errors?: unknown[];
  data?: {
    payload_count?: number;
    success_count?: number;
    failed_count?: number;
    errors?: unknown[];
  };
  meta?: FyndApiMeta;
  [key: string]: unknown;
}

/** Single order-item bag reference used in cancel/confirm/pack/dispatch requests */
export interface FyndOrderItemRef {
  orderItemId: string;
  quantity?: number;
  /** Used in cancel: triggers store reassignment on Fynd if true */
  storeReassignment?: boolean;
  /** Cancellation reason code (required for cancel) */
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
  /** Sale invoice number */
  invoiceNumber: string;
  /** "sale" | "return" */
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
  /** Mandatory — false = do not auto-dispatch after AWB update */
  autoDispatch: boolean;
}

/** Query params for GET /oms/v3/shipment/history */
export interface FyndShipmentHistoryParams {
  dateFrom?: string;
  dateTo?: string;
  /** Low-level bag status e.g. "bag_invoiced", "bag_confirmed" */
  orderStatus?: string;
  pageNumber?: number;
  pageSize?: number;
  locationCode?: string;
}

/** Print size for GET /oms/v3/shipment/invoice and /labels */
export type FyndPrintSize = "a4" | "a6" | "pos";

/** Konnect location-level credentials stored in Integration.credentials for FYND_OMS integrations */
export interface FyndKonnectLocationMapping {
  locationId: string;
  warehouseCode: string;
}

export interface FyndKonnectCredentialsLocationMode {
  mode: "location";
  /** Konnect location-level username used for /aggregator/v1/token */
  username: string;
  /** Konnect location-level password used for /aggregator/v1/token */
  password: string;
  /** Optional explicit mapping between Konnect location_id and internal warehouse.code */
  locations?: FyndKonnectLocationMapping[];
}

export type FyndKonnectCredentials = FyndKonnectCredentialsLocationMode;

import { z } from "zod";

/** Zod schema for runtime validation of FyndKonnectCredentials */
export const FyndKonnectCredentialsSchema = z.object({
  mode: z.literal("location"),
  username: z.string().min(1),
  password: z.string().min(1),
  locations: z
    .array(
      z.object({
        locationId: z.string().min(1),
        warehouseCode: z.string().min(1),
      })
    )
    .optional(),
});
