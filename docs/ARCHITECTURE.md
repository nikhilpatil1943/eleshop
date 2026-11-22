# System Architecture & White-Label Reuse Guide

## 1. Three-Portal Configuration-Driven Architecture

The platform separates business identity and operational configuration from reusable React and Node.js code so a single codebase can power **Sarwadnya Computer (Chalisgaon)** today and any other computer/electronics retailer tomorrow with its own deployment and MongoDB Atlas database.

1. **Platform Super-Admin Portal (`super_admin`)**:
   - Controls platform-level feature entitlements (`platformAllowed`) independently from shop activation (`shopEnabled`).
   - Reviews immutable security audit logs, browses the live `/api/v1` API reference, and triggers clean business-configuration reloads.
2. **Shop Admin Portal (Desktop-First — `owner`, `admin`, `product_manager`, `order_manager`, `staff`)**:
   - Neutral, high-legibility operational interface unaffected by storefront color edits.
   - Manages multi-variant products with dynamic category specification forms, SKU-level branch inventory & immutable ledger, order fulfilment & returns, promotional campaigns & coupons, homepage layout, shop-level feature flags, staff RBAC, and the **Appearance & Theme Editor**.
3. **Customer Storefront Portal (Mobile-First + 1440px Desktop)**:
   - Driven 100% by `GET /api/v1/config/public` (logo SVGs, dynamic CSS custom property theme tokens, homepage section visibility/ordering, pricing display settings, active optional modules).

## 2. Clean Repository Separation

```text
├── backend/src/
│   ├── config/        # Validated env.ts (secrets stay server-side)
│   ├── models/        # Mongoose Atlas schemas & indexes
│   ├── repositories/  # Dual-mode StoreRepository (MongoDB Atlas or atomic local JSON)
│   ├── services/      # Pure business logic: auth, catalog, inventory, pricing, order, config
│   ├── middleware/    # JWT auth, RBAC, feature-flag guards, Zod validator, rate limiter
│   ├── routes/        # Versioned REST routers mounted under /api/v1/*
│   ├── utils/         # scrypt hashing, HS256 JWT, Razorpay HMAC-SHA256, NoSQL sanitizer
│   ├── app.ts         # Express application factory
│   └── server.ts      # Standalone backend entry point (PORT=5000)
├── frontend/src/
│   ├── contexts/      # ConfigProvider (CSS tokens), AuthProvider, CartProvider
│   ├── services/      # Typed REST API client (in-memory Bearer token)
│   ├── components/    # Reusable UI & AuthModal
│   └── portals/       # customer/, shop-admin/, platform-admin/
├── shared/            # Shared TypeScript types, Zod schemas, paise math, WCAG contrast check
├── business-configs/
│   └── sarwadnya-computer/
│       ├── store.config.json
│       ├── seed-data/catalog.json
│       └── brand/     # Original SVG logo.svg, logo-dark.svg, logo-mark.svg, favicon.svg
├── scripts/           # seed.ts and 12-point acceptance-tests.ts
├── docs/              # Architecture, API Reference, Setup & Deployment guides
└── server.ts          # Unified local/production Express + Vite runner (PORT=3000)
```

## 3. Inventory State Machine & Concurrency Protection

- **Separate Concerns**: Product lifecycle (`draft | published | unpublished | archived | discontinued`) is stored independently from derived stock availability (`in_stock | low_stock | out_of_stock`).
- **Formula**: `available = max(0, onHand - reserved)`.
- **Atomic Concurrency**: All checkout reservations execute inside an exclusive async mutex (and conditional MongoDB write path) so simultaneous buyers targeting the final unit serialize cleanly — the first succeeds (`201`), the second receives `409 INSUFFICIENT_STOCK`.
- **Exact Stock Transitions**:
  1. **Order Created (Razorpay Test or COD)**: Creates time-limited reservation (`reserved += qty`, `onHand` unchanged).
  2. **Payment Failed / Timeout / Cancelled (Pre-Dispatch)**: Releases reservation (`reserved -= qty`, `onHand` unchanged).
  3. **Order Dispatched**: Atomically converts reservation to physical deduction (`onHand -= qty`, `reserved -= qty`, `stockDeducted = true`, idempotent).
  4. **Returned & Inspected**: Never auto-restocks on refund! Requires explicit `sellable` inspection (`onHand += qty`) or `damaged` classification (`damaged += qty`, sellable stock unchanged).
  5. **Audit Trail**: Every mutation appends an immutable record to `inventoryTransactions`.

## 4. Onboarding a New Retail Business (Zero Code Changes)

1. Copy `business-configs/sarwadnya-computer/` to `business-configs/<new-shop-id>/`.
2. Replace `brand/*.svg` and mirror to `public/brand/<new-shop-id>/`.
3. Update `store.config.json` (business name, city/branch info, default theme preset, categories, and feature flags) and `seed-data/catalog.json`.
4. Provision a dedicated MongoDB Atlas database and set `BUSINESS_CONFIG_ID=<new-shop-id>` and `MONGODB_URI=...` in `.env`.
5. Run `npm run seed` and start the application.
