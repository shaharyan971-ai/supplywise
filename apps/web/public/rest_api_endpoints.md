# 🚀 Supplywise REST API Endpoint Reference (Postman / REST Client Format)

This document lists the actual HTTP methods, full URLs, headers, and request payloads for all external marketplace APIs integrated in this project. Use these templates to test the endpoints in Postman, Thunder Client, Insomnia, or curl.

*   **API Base URL (Sandbox)**: `https://api.uat.fynd.com` (defined via `FYND_API_URL`)
*   **API Base URL (Production)**: `https://api.fynd.com` (defined via `FYND_PROD_URL`)

---

## 1. Authentication

### Get Access Token
```http
POST https://api.uat.fynd.com/aggregator/v1/token
Content-Type: application/json

{
  "username": "your_konnect_username",
  "password": "your_konnect_password"
}
```

---

## 2. Product Catalog & Inventory (IMS v3)

### Get Listed Catalog SKUs
```http
GET https://api.uat.fynd.com/ims/v3/listings?page_no=1&page_size=50
x-access-token: {{your_access_token}}
Content-Type: application/json
```

### Get Listings Count
```http
GET https://api.uat.fynd.com/ims/v3/listings/count
x-access-token: {{your_access_token}}
Content-Type: application/json
```

### Push Inventory Quantities
```http
PUT https://api.uat.fynd.com/ims/v3/inventory
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "sku": "RAY-SUIT-A-104",
    "quantity": 25,
    "location_id": "LOCATION_01"
  }
]
```

### Update Product Pricing (ESP & MRP)
```http
PUT https://api.uat.fynd.com/ims/v3/price
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "location_id": "LOCATION_01",
    "sku": "RAY-SUIT-A-104",
    "esp": 1299.00,
    "mrp": 1999.00,
    "currency": "INR"
  }
]
```

---

## 3. Order & Shipment Management (OMS v3)

### Query Shipments by Status
```http
GET https://api.uat.fynd.com/oms/v3/shipment?orderStatus=CREATED&pageNumber=0&pageSize=50
x-access-token: {{your_access_token}}
Content-Type: application/json
```

### Query Historical Shipments
```http
GET https://api.fynd.com/oms/v3/shipment/history?dateFrom=2026-06-01&orderStatus=DELIVERED
x-access-token: {{your_access_token}}
Content-Type: application/json
```

### Get Details for a Specific Order
```http
GET https://api.uat.fynd.com/oms/v3/shipment/info?orderId=shipment_id_987
x-access-token: {{your_access_token}}
Content-Type: application/json
```

### Confirm Shipment Bags
```http
POST https://api.uat.fynd.com/oms/v3/shipment/confirm
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987",
    "orderItems": [
      {
        "orderItemId": "bag_item_id_111",
        "quantity": 1
      }
    ]
  }
]
```

### Pack Shipments
```http
POST https://api.uat.fynd.com/oms/v3/shipment/pack
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987"
  }
]
```

### Dispatch Shipments
```http
POST https://api.uat.fynd.com/oms/v3/shipment/dispatch
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987"
  }
]
```

### Cancel Shipment Items
```http
POST https://api.uat.fynd.com/oms/v3/shipment/cancel
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987",
    "orderItems": [
      {
        "orderItemId": "bag_item_id_111",
        "quantity": 1,
        "reasonCode": "OUT_OF_STOCK",
        "storeReassignment": false
      }
    ]
  }
]
```

### Update Order Invoice & Packaging Details
```http
POST https://api.uat.fynd.com/oms/v3/shipment/invoiceUpdate
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987",
    "invoiceNumber": "INV-2026-0001",
    "invoiceType": "sale",
    "orderItems": [
      {
        "orderItemId": "bag_item_id_111",
        "quantity": 1
      }
    ],
    "packages": [
      {
        "packageId": "PKG-001",
        "packageLengthCm": 20,
        "packageWidthCm": 15,
        "packageHeightCm": 10,
        "packageWeightGms": 500
      }
    ]
  }
]
```

### Update Self-Ship Courier (AWB) Tracking
```http
PUT https://api.uat.fynd.com/oms/v3/shipment/awb
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987",
    "awbNumber": "AWB883719028",
    "courierName": "BlueDart",
    "autoDispatch": true
  }
]
```

### Get Courier Details
```http
POST https://api.uat.fynd.com/oms/v3/shipment/courierDetails
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987"
  }
]
```

### Generate Customer Invoice PDF
```http
POST https://api.uat.fynd.com/oms/v3/shipment/invoice?printSize=a4
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987"
  }
]
```

### Generate Shipping Label & Packing Slip PDF
```http
POST https://api.uat.fynd.com/oms/v3/shipment/labels?printSize=a6
x-access-token: {{your_access_token}}
Content-Type: application/json

[
  {
    "orderId": "shipment_id_987"
  }
]
```
