# Sarwadnya Commerce Platform — REST API Documentation (`/api/v1`)

All endpoints return a consistent JSON envelope:

```json
// Success
{ "success": true, "data": { ... } }

// Error
{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human readable explanation" } }
```

## Authentication & Headers

- **Bearer Token**: `Authorization: Bearer <jwt_token>` (stored in React memory on the web client).
- **HttpOnly Cookie**: `sc_session` (`HttpOnly; Secure; SameSite=None; Partitioned`) set automatically on login/register for seamless refresh persistence.
- **CSRF Header**: Include `X-Requested-With: XMLHttpRequest` on state-changing requests.
- **Monetary Representation**: All currency fields end in `Paise` (integer INR paise: `₹49,999` = `4999900`) to eliminate floating-point rounding errors.

---

## 1. Authentication & Accounts (`/api/v1/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/auth/status` | Public | Returns `{ needsOwnerSetup, googleSignInEnabled, businessName }`. |
| `POST` | `/api/v1/auth/bootstrap-owner` | One-Time Public | Claims the initial `super_admin` owner account when no owner exists. Locks permanently once claimed. Body: `{ name, email, password, phone? }`. |
| `POST` | `/api/v1/auth/register` | Public | Registers a `customer` account (scrypt-hashed password). Body: `{ name, email, password, phone? }`. |
| `POST` | `/api/v1/auth/login` | Public | Authenticates email & password, sets session cookie, and returns `{ user, token }`. |
| `POST` | `/api/v1/auth/logout` | Public | Clears the `sc_session` cookie. |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns the authenticated user profile, addresses, and wishlist. |
| `POST` | `/api/v1/auth/addresses` | Authenticated | Adds a validated Indian delivery address (`pincode` 6-digit regex). |
| `POST` | `/api/v1/auth/wishlist/:productId` | Authenticated | Toggles a product in wishlist (enforces `wishlist` feature flag). |
| `POST` | `/api/v1/auth/staff` | `owner`, `super_admin` | Creates a role-restricted staff account (`admin`, `product_manager`, `order_manager`, `staff`). |

---

## 2. Configuration, Theme Editor & Feature Flags (`/api/v1/config`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/config/public` | Public | Loads active business config, published theme tokens, homepage sections, categories, brands, and feature flags. |
| `PUT` | `/api/v1/config/theme` | `admin`, `owner`, `super_admin` | Validates HEX tokens & updates storefront theme (`mode: "draft" | "publish"`). Returns WCAG AA contrast audit results. |
| `POST` | `/api/v1/config/theme/reset` | `admin`, `owner`, `super_admin` | Resets storefront theme to a preset (`presetId`, defaults to `sarwadnya-royal-blue`). |
| `PUT` | `/api/v1/config/shop` | `admin`, `owner`, `super_admin` | Updates homepage section order/visibility, announcement bar, pricing display settings, inventory display, and COD toggle. |
| `PUT` | `/api/v1/config/features/shop` | `admin`, `owner`, `super_admin` | Toggles shop-level optional modules. Returns `403 PLATFORM_FEATURE_LOCKED` if disallowed by Platform Admin. |
| `PUT` | `/api/v1/config/features/platform` | `super_admin` | Controls platform-level module entitlements. Disabling a module automatically hides it at shop level without deleting data. |
| `POST` | `/api/v1/config/platform/reset-seed` | `super_admin` | Reloads clean business configuration and demonstration seed data from `business-configs/<id>/`. |

---

## 3. Product Catalogue & Dynamic Form Templates (`/api/v1/catalog`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/catalog/products` | Public | Paginated public product listing. Query params: `search`, `category`, `brand`, `minPricePaise`, `maxPricePaise`, `availability=in_stock`, `featured=true`, `deals=true`, `sort=featured|price_asc|price_desc|newest`, `page`, `limit`. |
| `GET` | `/api/v1/catalog/products/:slugOrId` | Public | Fetches published product detail, per-variant pricing/stock status, technical specs, approved reviews, and related products. |
| `GET` | `/api/v1/catalog/categories` | Public | Lists active product categories. |
| `GET` | `/api/v1/catalog/brands` | Public | Lists active brands. |
| `GET` | `/api/v1/catalog/form-templates` | Public | Lists category-specific dynamic specification templates (`schemaVersion` + typed field definitions). |
| `GET` | `/api/v1/catalog/admin/products` | Shop Staff | Lists all products across lifecycle states (`draft`, `published`, `unpublished`, `archived`, `discontinued`). |
| `POST` | `/api/v1/catalog/admin/products` | `product_manager`+ | Creates a product with multi-variant SKUs, unique SKU checks, opening stock balances, and required category specification validation. |
| `PUT` | `/api/v1/catalog/admin/products/:id` | `product_manager`+ | Updates product metadata, specifications, or variants. |
| `PATCH` | `/api/v1/catalog/admin/products/:id/status` | `product_manager`+ | Transitions lifecycle state (`draft`, `published`, `unpublished`, `archived`, `discontinued`). |
| `POST` | `/api/v1/catalog/admin/products/:id/duplicate` | `product_manager`+ | Clones a product as a Draft with unique variant SKUs and zero opening stock. |
| `DELETE` | `/api/v1/catalog/admin/products/:id` | `product_manager`+ | Soft-archives by default; `?permanent=true` deletes permanently ONLY if unreferenced by orders (`409 PRODUCT_REFERENCED_BY_ORDERS` otherwise). |
| `POST` | `/api/v1/catalog/admin/products/bulk-status` | `product_manager`+ | Bulk lifecycle transition (`{ productIds, status }`) with audit logging. |

---

## 4. Inventory Balances, Reservations & Audit Ledger (`/api/v1/inventory`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/inventory/balances` | Shop Staff | Lists SKU balances (`onHand`, `reserved`, `available`, `lowStockThreshold`, derived `stockStatus`). Supports `?status=in_stock|low_stock|out_of_stock&search=`. |
| `POST` | `/api/v1/inventory/adjust` | `staff`+ | Performs controlled stock receipt or adjustment (`delta`, mandatory `reason`, `note`, optional `lowStockThreshold`). Prevents negative on-hand or reducing below active reservations. Appends to immutable ledger. |
| `PATCH` | `/api/v1/inventory/threshold` | `product_manager`+ | Updates low-stock reorder threshold for a specific variant SKU. |
| `GET` | `/api/v1/inventory/transactions` | Shop Staff | Chronological immutable stock movement ledger (`?sku=&limit=`). |
| `GET` | `/api/v1/inventory/reservations` | Shop Staff | Lists active, consumed, released, and expired checkout reservations. |

---

## 5. Pricing, Orders, Razorpay Test Payments & Shipping (`/api/v1`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/pricing/cart-preview` | Optional Auth | Server-side cart pricing, active campaign discounts, coupon validation, GST calculation, and live stock warnings. |
| `GET/POST` | `/api/v1/pricing/campaigns` | Public GET / Admin POST | Manage percentage or fixed promotional campaigns (`all`, `category`, `brand`, `product`). |
| `GET/POST` | `/api/v1/pricing/coupons` | Staff GET / Admin POST | Manage checkout coupons (`minOrderPaise`, `maxDiscountPaise`, `perCustomerLimit`, `expiresAt`). |
| `GET` | `/api/v1/shipping/serviceability/:pincode` | Public | Validates 6-digit Indian PIN code and returns delivery ETA & shipping rate estimate (explicitly tagged simulated when Shiprocket is unconfigured). |
| `POST` | `/api/v1/orders` | Authenticated | Atomically validates stock, creates time-limited inventory reservations (serialized via mutex to prevent concurrent overselling), persists price snapshots, and initiates Razorpay Test or COD order. |
| `GET` | `/api/v1/orders/my` | Authenticated | Lists authenticated customer's orders and shipment tracking. |
| `POST` | `/api/v1/orders/:id/cancel` | Customer Owner / Staff | Cancels a pre-dispatch order and releases reserved inventory. |
| `POST` | `/api/v1/payments/razorpay/test-authorize` | Authenticated | Test Mode simulator endpoint: simulates UPI/Card/Netbanking approval (returning signed test payment payload) or failure (immediately releasing reserved stock). |
| `POST` | `/api/v1/payments/razorpay/verify` | Authenticated | Cryptographically verifies Razorpay HMAC-SHA256 signature (`orderId|paymentId`) using `timingSafeEqual` before marking the order paid. Idempotent. |
| `GET` | `/api/v1/admin/orders` | `order_manager`+ | Lists all shop orders with status & search filters. |
| `PATCH` | `/api/v1/admin/orders/:id/status` | `order_manager`+ | Advances order lifecycle: `dispatched` atomically converts reservation to physical deduction + generates AWB; `cancelled` releases reservation; `returned_inspected` requires `restockCondition: "sellable" | "damaged"`. |
| `GET/POST` | `/api/v1/reviews` | Public GET / Auth POST | Product ratings & reviews (enforces `customerReviews` feature flag). |
| `POST` | `/api/v1/enquiries` | Public | Submits product enquiries, repair bookings (`repairBooking` flag), or bulk quotations (`quotationSystem` flag). |
| `GET` | `/api/v1/modules/pc-builder/components` | Public (Feature Gated) | Returns PC Builder components ONLY when `pcBuilder` is enabled at both Platform and Shop levels (`403` otherwise). |
| `GET` | `/api/v1/admin/dashboard` | Shop Staff | Returns sales KPIs, pending/completed counts, low-stock alerts, recent orders, and revenue by category. |
| `GET` | `/api/v1/admin/audit-logs` | `admin`+ | Returns chronological security & operational audit logs. |
| `GET` | `/api/v1/docs` | Public | Machine-readable API catalog consumed by the Platform Super-Admin portal. |
