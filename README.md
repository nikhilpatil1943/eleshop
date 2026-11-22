# Sarwadnya Computer — Configuration-Driven MERN E-Commerce Platform

A production-oriented, white-label computer and electronics retail platform built on the **MERN stack (MongoDB/Mongoose, Express.js, React, Node.js, TypeScript, Tailwind CSS, Zod)** for **Sarwadnya Computer (Chalisgaon, Maharashtra, India)**.

Designed with **three distinct portals** and strict separation between reusable application code (`backend/`, `frontend/`, `shared/`) and per-business configuration (`business-configs/sarwadnya-computer/`).

---

## Three Customizable Portals

1. **Customer Storefront Portal (Mobile-First + 1440px Desktop)**
   - Dynamic homepage rendered directly from configurable section visibility & ordering.
   - Multi-variant product catalogue (RAM/SSD/Color configurations), live search, category/brand/in-stock filters, image zoom, dynamic technical specification tables, PIN code delivery serviceability check, reviews, and product enquiries.
   - Server-validated shopping cart, promotional campaigns, coupon codes (`WELCOME500`, `SARWADNYA10`), **Razorpay Test Mode** checkout with backend HMAC-SHA256 signature verification, Cash on Delivery, and Customer Order History/Tracking.
2. **Shop Admin Portal (Desktop-First)**
   - Operations Overview Dashboard (revenue, orders, low-stock alerts, recent orders).
   - **Products & Catalogue**: Multi-variant SKU editor, dynamic category specification forms, lifecycle controls (`Draft`, `Published`, `Unpublished`, `Archived`, `Discontinued`), duplicate, bulk status updates, and permanent-delete protection when orders exist.
   - **Inventory & Stock Ledger**: SKU-level `On-Hand`, `Reserved`, `Available-to-Sell`, configurable reorder thresholds, controlled stock receipt/adjustment with mandatory reasons, active reservations viewer, and immutable movement history.
   - **Orders & Fulfilment**: Order status workflow (Dispatch deducts stock & generates AWB; Cancel releases reservation; Inspected Returns separate sellable restock from damaged goods).
   - **Pricing, Campaigns & Coupons**: Integer-paise pricing engine with priority rules and schedule enforcement.
   - **Appearance & Theme Editor**: Curated retail presets (including recommended **Sarwadnya Royal Blue**), color pickers & HEX inputs, real-time WCAG AA contrast checks, live storefront preview, Draft/Publish/Reset controls.
   - **Storefront Layout & Shop Feature Flags**: Reorder/hide homepage sections and toggle permitted optional modules.
   - **Enquiries & Staff RBAC**: Manage customer enquiries and create role-scoped staff accounts.
3. **Platform Super-Admin Portal**
   - Platform-level feature entitlement gate (`platformAllowed` vs `shopEnabled`).
   - Built-in REST API Reference browser (`/api/v1/docs`), immutable Audit Trail, and clean Business Configuration reset.

---

## Quick Start

```bash
npm install
npm run seed
npm run dev
```

Visit **http://localhost:3000** and click **Claim Owner Portal** to create your first Owner & Super-Admin account securely via email & password.

---

## Documentation Index

- **[Architecture & White-Label Reuse Guide](docs/ARCHITECTURE.md)**
- **[Comprehensive REST API Reference (`/api/v1`)](docs/API_REFERENCE.md)**
- **[Windows Local Setup, MongoDB Atlas, Razorpay Test Mode & Deployment](docs/SETUP_AND_DEPLOYMENT.md)**
- **[Sarwadnya Computer Business Config Package](business-configs/sarwadnya-computer/README.md)**

---

## Feature Implementation Matrix

| Module / Capability | Status | Notes |
| :--- | :--- | :--- |
| Email/Password Auth (`scrypt` + HS256 JWT + HttpOnly Cookie) | **Implemented & Tested** | Includes one-time secure Owner Claim & role-based staff creation |
| Configuration-Driven Branding, SVG Logos & Homepage Sections | **Implemented & Tested** | Loaded from `business-configs/sarwadnya-computer/store.config.json` |
| Appearance & Theme Editor (Presets, HEX, Live Preview, WCAG AA) | **Implemented & Tested** | Persists draft/published tokens via CSS variables; neutral admin UI |
| Multi-Variant Catalogue, Lifecycle & Dynamic Spec Templates | **Implemented & Tested** | Backend SKU uniqueness, required spec validation, soft-archive safety |
| Inventory Accounting, Reservations, Oversell Lock & Ledger | **Implemented & Tested** | Concurrent last-unit checkout tested in `npm run test:acceptance` |
| Integer-Paise Pricing Engine, Campaigns & Coupons | **Implemented & Tested** | Server-side calculation only (`WELCOME500`, `SARWADNYA10`) |
| Razorpay Payment Integration | **Test Mode Simulator + Real HMAC Verification** | Real `crypto.timingSafeEqual` HMAC-SHA256 verification; add `rzp_test_` keys in `.env` for live Razorpay SDK |
| Pan-India Shipping & PIN Serviceability | **Mock Shipping Adapter** | Provider-independent adapter ready for Shiprocket credentials in `.env` |
| Optional Modules (PC Builder, Repair Booking, Comparison, etc.) | **Architecture & Flags Implemented (Disabled by Default)** | Hidden in UI and blocked (`403`) at API until enabled in Shop/Platform portals |
| MongoDB Atlas Persistence | **Implemented (Auto-Activates via `MONGODB_URI`)** | Uses Mongoose models when `MONGODB_URI` is set; atomic local JSON store when unset |

---

## Unverified Sarwadnya Business Details Requiring Confirmation

All unverified business facts are clearly marked `[UNVERIFIED PLACEHOLDER]` in `business-configs/sarwadnya-computer/store.config.json`:
- Verified street address in Chalisgaon, Maharashtra
- Official business phone / WhatsApp number and support email
- Store opening hours & holiday schedule
- Legal entity name and GSTIN
- Official social media handles & final policy text
