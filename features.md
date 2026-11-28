# Platform Features (`features.md`)

A complete feature inventory of the **Sarwadnya Computer** multi-portal MERN e-commerce platform.

---

## 1. Strict Three-Portal Architecture & URL Separation

- **Customer Storefront (`/`)**: Public, mobile-first retail storefront with zero links or references to staff, shop operations, or admin portals anywhere in the header, announcement bar, mobile menu, or footer.
- **Shop Operations Portal (`/shop`)**: Dedicated private operational workspace with `noindex, nofollow` robots protection, standalone portal sign-in screen, and role-based access control.
- **Super Admin Portal (`/admin`)**: Dedicated platform & business governance console with `noindex, nofollow` protection, restricted strictly to `super_admin` accounts.

---

## 2. Customer Storefront (`/`)

- **Classy Midnight Sapphire Visual System**: Refined maritime navy (`#102A43`), crisp sapphire CTAs (`#1B4F9C`), soft alabaster canvas (`#F6F8FB`), hairline borders (`#DCE4EE`), and `Plus Jakarta Sans` + `DM Sans` typography—fully overridable from the Theme Editor.
- **Configuration-Driven Homepage**: Dynamically renders visible hero slides, category grid, featured hardware, active offers/deals, value propositions, verified customer reviews, and confirmed Chalisgaon branch details based on section visibility & ordering.
- **Honest Storefront Copy**: Only verified business details are shown publicly; unverified branch placeholders remain hidden until confirmed in `/admin`.
- **Multi-Variant Product Discovery**:
  - Live keyword search, category pills, brand filters, in-stock filter, sort options (featured, newest, price low-to-high, price high-to-low).
  - Product detail modal with multi-image gallery, thumbnail switching, variant selector (RAM/SSD/Color), dynamic category-specific technical specification table, GST-inclusive pricing breakdown, and manufacturer warranty summary.
  - PIN code delivery serviceability check, customer reviews, wishlist toggle, and product enquiry form.
- **Shopping Cart, Coupons & Honest Checkout**:
  - Real-time server-validated cart pricing in integer paise (prevents floating-point rounding drift).
  - Coupon code validation (`WELCOME500`, `SARWADNYA10`) and automatic promotional campaign calculation.
  - Saved shipping addresses and **Cash on Delivery** always available when enabled.
  - **Honest Online Payment Gating**: Razorpay checkout is shown only when real Razorpay credentials are configured (or when local testing mode is explicitly opted in). Never presents fake payment confirmations.
  - Customer Order History with live status badges and tracking details.

---

## 3. Shop Operations Portal (`/shop`)

- **Operations Overview Dashboard**: Real-time revenue, total orders, active SKU counts, low-stock alert feed, and recent order summary.
- **Products & Catalogue Manager**:
  - Full **Create & Edit Product** modal with multi-variant SKU pricing (MRP & Selling Price), opening stock, low-stock threshold, GST rate, warranty summary, and dynamic category specification fields.
  - **Multi-Image Gallery Manager**: Drag-free reorder controls, primary cover designation, alt text editing, direct local/Cloudinary image upload, and delete controls.
  - Lifecycle management (`Draft`, `Published`, `Unpublished`, `Archived`, `Discontinued`), one-click duplicate, bulk status updates, and permanent-delete protection when orders reference a product.
  - **Bulk CSV Export & Import**: One-click CSV export of the full product/variant catalog and Bulk CSV import with duplicate SKU detection, schema validation, and downloadable row-level error report.
  - Responsive mobile cards on small viewports + clean tabular layout on desktop.
- **Inventory & Stock Accounting**:
  - SKU-level `On-Hand`, `Reserved`, and `Available-to-Sell` balances with automatic status derivation (`In Stock`, `Low Stock`, `Out of Stock`).
  - Controlled stock adjustments (Purchase Receipt, Manual Stock Count, Damaged Goods, Returned Sellable) with mandatory reason and note.
  - Active stock reservations viewer and immutable **Stock Movement Ledger** audit history.
- **Orders & Fulfilment**:
  - Order lifecycle workflow (`Pending`, `Confirmed`, `Packed`, `Dispatched`, `Delivered`, `Cancelled`, `Returned`).
  - Dispatch converts stock reservations into physical on-hand deductions and records manual fulfilment details (or Shiprocket AWB when configured).
  - Pre-dispatch cancellation releases reservations cleanly without corrupting stock.
  - Inspected returns distinguish sellable restock from damaged stock.
- **Pricing, Campaigns & Coupons**:
  - Create percentage or flat-amount promotional campaigns with priority and date windows.
  - Create and toggle coupon codes with minimum order value and usage limits.
- **Appearance & Theme Editor**:
  - 4 curated retail presets (`Midnight Sapphire`, `Nordic Cobalt`, `Obsidian Executive`, `Oxford Slate & Teal`).
  - Live color pickers + HEX inputs, corner radius toggle (`Sharp`, `Balanced`, `Rounded`), display/body font selectors, live mini-storefront preview, real-time WCAG AA contrast ratio badges, and Draft / Publish / Reset controls.
- **Storefront Layout, Enquiries & Staff Management**:
  - Reorder and toggle homepage sections, customize store policies, manage customer enquiries, and toggle shop-permitted optional modules.

---

## 4. Super Admin Portal (`/admin`)

- **Business Profile & Logo Uploader**: Edit business name, legal name, tagline, SEO metadata, Chalisgaon branch contact fields (with `"Needs client confirmation"` markers), social links, and upload Light Logo, Dark Logo, Monogram Mark, and Favicon directly.
- **Embedded Appearance & Theme Editor**: Full theme governance directly from `/admin`.
- **Dual-Mode Business Config (JSON + Backups)**:
  - **Export Sanitized JSON** (zero secrets included).
  - **Import JSON** with strict schema validation, secret-key rejection, interactive field-by-field **Diff Preview**, explicit **Merge vs. Replace** mode, and automatic pre-apply backup.
  - **Safe Reload from Disk JSON** (`./config/businesses/<id>.json`) with diff preview and confirmation guard.
  - **Versioned Backups & One-Click Restore** for every configuration change.
- **Live Integrations & Environment Health Matrix**: Real-time read-only status (`Configured`, `Mock Active`, `Not Configured`, `Active Local Fallback`) for MongoDB, Razorpay, Shiprocket, Cloudinary/Local Media, Google Sign-In, SMTP, and JWT Security.
- **Platform Feature Entitlements**: Master `platformAllowed` switches controlling which optional modules a shop is permitted to activate.
- **Staff & Role Governance**: Create staff accounts (`super_admin`, `owner`, `admin`, `product_manager`, `inventory_manager`, `order_manager`, `content_manager`, `staff`), update roles inline, deactivate/reactivate accounts (immediately revoking login), and issue temporary passwords with mandatory first-login password change.
- **Audit Trail & Live API Reference**: Filterable administrative action history and built-in REST API catalog (`/api/v1/docs`).

---

## 5. Authentication, Security & Integrity Controls

- **Password Hashing**: `crypto.scrypt` with per-user salt and constant-time comparison (`crypto.timingSafeEqual`).
- **Session Management**: Signed HS256 JWT stored in `HttpOnly`, `Secure`, `SameSite=None`, `Partitioned` cookie plus Bearer token header support.
- **Flexible Portal Login**: Staff and admins can sign in using either **Email or Username** + Password.
- **Once-Only Bootstrap & Mandatory Rotation**: First Super Admin created via `.env` or one-time claim form; temporary passwords enforce a full-screen password-change gate before portal access.
- **Optional Google Sign-In**: Strictly off by default; activates only when `GOOGLE_SIGNIN_ENABLED=true` and `GOOGLE_CLIENT_ID` are provided.
- **Media Upload Hardening**: Binary magic-byte inspection for JPEG/PNG/WebP, SVG active-script/event-handler sanitization, 5 MB file limit, and `X-Content-Type-Options: nosniff` headers.
- **Razorpay Webhook & Signature Verification**: Constant-time HMAC-SHA256 verification on both checkout verify and `POST /api/v1/webhooks/razorpay`.
- **Concurrent Oversell Protection**: Atomic reservation locking prevents two simultaneous buyers from claiming the last unit in stock.

---

## 6. Deployment & Portability

- **Windows & Linux Local Ready**: Single cross-platform `npm run dev` and `npm start` without POSIX-only env prefixes.
- **Vercel Serverless Ready**: Preconfigured `vercel.json` and `api/index.ts` catch-all Express adapter + SPA fallback for `/`, `/shop`, and `/admin`.
- **Dual Persistence Engine**: Seamless switch between MongoDB Atlas (`MONGODB_URI`) and local atomic JSON store for zero-friction local evaluation.
- **Swappable Media Storage**: Local disk adapter out of the box (`.uploads/<configId>/`), automatically switching to Cloudinary when `CLOUDINARY_*` keys are supplied.
