# Business Configuration & Reuse Guide (`configuration.md`)

This document is the authoritative specification for configuring, branding, exporting, importing, and white-labeling this multi-portal e-commerce platform—written for both human operators and AI coding agents.

---

## 1. Core Architectural Principle: Code vs. Business Configuration

All application code lives inside `backend/`, `frontend/`, `shared/`, `src/`, and `api/`. **No business name, logo, phone number, address, color token, or store policy is hardcoded inside UI components or API routes.**

Instead, every business-specific setting lives in a validated **Business Configuration** managed in two synchronized ways:
1. **Disk Baseline JSON**: `./config/businesses/<BUSINESS_CONFIG_ID>.json` (kept strictly outside `public/` so raw config metadata is never directly exposed as a static file).
2. **Super Admin UI (`/admin`)**: Interactive profile, logo uploader, theme editor, homepage layout, feature modules, and JSON Import/Export/Backup manager persisted in the active database (MongoDB Atlas when `MONGODB_URI` is set, or the local JSON state file when running locally without MongoDB).

---

## 2. Configuration Precedence Order (4 Levels)

At runtime, settings resolve in this exact order (higher levels override lower levels):

1. **Built-in Safe Defaults**: Fallback defaults defined in code (`shared/schemas/index.ts` and `backend/src/config/env.ts`).
2. **Baseline Disk JSON**: Loaded from `${BUSINESS_CONFIG_DIR}/${BUSINESS_CONFIG_ID}.json` (defaults to `./config/businesses/sarwadnya-computer.json`).
3. **Database Active Overrides (`/admin` UI & JSON Imports)**: Every save or JSON import increments `configVersion` and automatically saves a timestamped snapshot in `configBackups` before modifying active state.
4. **Environment Variables (`.env`)**: Secrets, API keys, database URI, JWT secret, bootstrap admin credentials, and runtime flags (`BYPASS_OPTIONAL_ENV_CHECKS`, `MOCK_INTEGRATIONS_ENABLED`). **Secrets are strictly `.env`-only—they are never included in JSON exports and are rejected if supplied in JSON imports.**

---

## 3. Folder Structure

```text
./config/
  businesses/
    sarwadnya-computer.json        # Baseline Business Configuration JSON (outside public/)
    <your-new-shop>.json           # Add another business by dropping a JSON file here

./public/
  brand/
    sarwadnya-computer/
      logo.svg                     # Light-surface primary horizontal wordmark
      logo-dark.svg                # Dark-surface wordmark
      logo-mark.svg                # Square monogram icon
      favicon.svg                  # Browser tab icon

./.uploads/
  <configId>/                      # Local image uploads (gitignored; uses /tmp on Vercel)
```

---

## 4. Environment Variables Reference (`.env`)

Copy `.env.example` to `.env` for local development or configure these in the Vercel Dashboard under **Settings -> Environment Variables**.

### Required Core Variables
| Variable | Default / Example | Required | Purpose |
| :--- | :--- | :--- | :--- |
| `PORT` | `3000` | No (defaults `3000`) | HTTP port for the Express + Vite server |
| `NODE_ENV` | `development` / `production` | No | Controls logging, error detail visibility, and static build serving |
| `JWT_SECRET` | 32+ random characters | **Required in Production** | Signs HS256 HttpOnly auth cookies and Bearer tokens |
| `MONGODB_URI` | `mongodb+srv://...` | Recommended for Production / Vercel | Connects Mongoose to MongoDB Atlas. When omitted locally, falls back to local atomic JSON store (`.data/` or `/tmp` on Vercel) |
| `BUSINESS_CONFIG_DIR` | `./config/businesses` | No | Directory containing `<id>.json` files (path traversal outside workspace is blocked) |
| `BUSINESS_CONFIG_ID` | `sarwadnya-computer` | No | Active business JSON filename (without `.json`) |

### Bootstrap Super Admin (Once-Only)
| Variable | Purpose |
| :--- | :--- |
| `ADMIN_USERNAME` | Optional initial Super Admin username (e.g. `admin`) |
| `ADMIN_EMAIL` | Optional initial Super Admin email |
| `ADMIN_PASSWORD` | Initial password (min 8 chars). Only applied once when **zero** admin accounts exist; rotate or remove after first sign-in |

> If these are omitted, visit `/admin` or `/shop` on first run to use the one-time **Claim Owner Portal** setup form. Once an admin exists, the claim endpoint permanently locks (`409`).

### Optional Integration & Safety Toggles
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `BYPASS_OPTIONAL_ENV_CHECKS` | `true` | Allows booting without Razorpay, Shiprocket, Cloudinary, or Google credentials. **Never bypasses `JWT_SECRET` in production.** |
| `MOCK_INTEGRATIONS_ENABLED` | `false` | Must stay `false` in production. When `false`, missing payment/shipping credentials honestly disable online payment and fall back to Cash on Delivery + Manual Fulfilment (zero fake transactions). |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins (Vercel preview/production URLs are supported automatically) |
| `APP_URL` | `http://localhost:3000` | Public canonical URL of the deployment |

### Optional Third-Party Integrations (Leave Blank Until Ready)
| Integration | Variables | Behavior When Omitted |
| :--- | :--- | :--- |
| **Razorpay Payments** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online payment hidden at checkout; Cash on Delivery remains active (`POST /api/v1/orders` with `razorpay_*` returns `400 PAYMENT_GATEWAY_NOT_CONFIGURED`) |
| **Shiprocket Shipping** | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | Orders use honest Manual Branch Fulfilment instead of fabricated AWB numbers |
| **Cloudinary Media** | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Media uploader uses the local filesystem adapter (`.uploads/<configId>/`, served safely via `/api/v1/media/file/:filename`) |
| **Google Sign-In** | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_SIGNIN_ENABLED=true` | Disabled by default; login screens show only Email/Username + Password |
| **Email / SMTP** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Marked `Not Configured` in `/admin -> Integrations`; no fake email claims |

---

## 5. Complete Business Configuration JSON Schema & Field Reference

Every field below is validated via Zod (`shared/schemas/index.ts`) on load, UI save, and JSON import.

### Root Fields
- `configId` (`string`, slug): Unique business identifier matching the JSON filename (e.g. `"sarwadnya-computer"`).
- `configVersion` (`number`, integer >= 1): Auto-incremented on every Super Admin change or JSON import.
- `businessName` (`string`): Public brand name rendered in navbar, footer, receipts, and metadata.
- `legalName` (`string`): Registered entity name for invoices and footer copyright.
- `tagline` (`string`): Short value proposition displayed in hero and metadata.
- `description` (`string`): Summary used in SEO and About/Footer sections.
- `currency` (`"INR"` or ISO 4217 code), `currencySymbol` (`"₹"`), `locale` (`"en-IN"`).
- `logoUrl`, `logoDarkUrl`, `logoMarkUrl`, `faviconUrl` (`string`): Safe relative paths (`/brand/...`, `/api/v1/media/file/...`) or HTTPS URLs.
- `announcementText` (`string`), `announcementEnabled` (`boolean`): Optional top storefront banner.

### `seo`
- `title` (`string`): Browser `<title>` and OpenGraph title.
- `description` (`string`): Meta description.
- `keywords` (`string[]`): Relevant regional/category keywords.

### `branch`
- `branchId`, `branchName`, `city`, `state`, `pincode`, `country` (`string`)
- `addressPlaceholder`, `phonePlaceholder`, `emailPlaceholder`, `hoursPlaceholder`, `gstPlaceholder`, `mapUrl` (`string`): Leave empty (`""`) until verified by the business owner. Empty fields are **hidden on the public storefront** and flagged `"Needs client confirmation"` in `/admin`.
- `verified` (`boolean`): Set to `true` once business contact details are confirmed.

### `socialLinks`
- `instagram`, `facebook`, `youtube`, `whatsapp` (`string`): Leave `""` to omit unconfirmed social links from public footer.

### `navigation` (`Array`)
Each item: `{ id, label, categorySlug, visible, order }`. Controls top storefront navigation links.

### `theme`
- `activePresetId` (`string`): e.g. `"midnight-sapphire"`, `"nordic-cobalt"`, `"obsidian-executive"`, `"oxford-teal"`.
- `published` (`ThemeTokens`): Active live palette synced to CSS variables (`--sc-primary`, `--sc-secondary`, `--sc-accent`, `--sc-bg`, `--sc-surface`, `--sc-text`, `--sc-text-muted`, `--sc-btn-bg`, `--sc-btn-text`, `--sc-border`, `--sc-radius`, `--sc-font-display`, `--sc-font-body`).
  - `primary`, `secondary`, `accent`, `background`, `surface`, `text`, `textMuted`, `buttonBg`, `buttonText`, `border`: Valid 6-digit HEX colors (`#RRGGBB`).
  - `borderRadius`: `"sharp" | "balanced" | "rounded"`.
  - `fontDisplay`, `fontBody`: Typography families (`Plus Jakarta Sans`, `DM Sans`, `Inter`, `Outfit`, `Manrope`).
- `draft` (`ThemeTokens | null`): Unpublished staging theme edited in `/shop` or `/admin`.
- `presets` (`Array`): Curated theme presets available in the Appearance & Theme Editor.

### `homepageSections` (`Array`)
Each item: `{ id, type, label, title, subtitle, visible, order }`.
Supported `type` values: `"hero"`, `"categories"`, `"featured_products"`, `"todays_deals"`, `"why_shop_with_us"`, `"reviews"`, `"branch_contact"`.

### `heroSlides` (`Array`)
Each item: `{ id, kicker, headline, description, ctaLabel, ctaCategory, imageUrl }`.

### `pricingSettings`
- `showMrp`, `showStrikethrough`, `showDiscountPercent`, `showSavingsAmount` (`boolean`)
- `taxInclusiveLabel` (`string`)
- `promotionRuleMode`: `"highest_discount" | "stackable"`
- `defaultGstRatePercent` (`number`, e.g. `18`)
- `freeShippingThresholdPaise` (`number`, integer paise — e.g. `2500000` = ₹25,000)
- `flatShippingFeePaise` (`number`, integer paise — e.g. `24900` = ₹249)

### `inventorySettings`
- `branchId` (`string`)
- `showExactStockToCustomer` (`boolean`)
- `hideOutOfStock` (`boolean`): When `true`, hides out-of-stock SKUs from public catalogue listings.
- `reservationTtlMinutes` (`number`, e.g. `15`)
- `lowStockLabel`, `inStockLabel`, `outOfStockLabel` (`string`)
- `codReserveOnPlacement` (`boolean`)

### `features`
Two-tier entitlement matrix:
- `platformAllowed`: Controlled strictly by `super_admin` in `/admin`.
- `shopEnabled`: Controlled by Shop Admin/Owner in `/shop` (a module is active **only** if both `platformAllowed[key] === true` AND `shopEnabled[key] === true`).
Keys: `wishlist`, `customerReviews`, `productComparison`, `pcBuilder`, `repairBooking`, `refurbishedProducts`, `quotationSystem`, `warrantyManagement`, `loyaltyProgram`, `notifyMeWhenAvailable`, `bulkEnquiries`, `advancedAnalytics`.

### `integrations`
- `paymentMode`: `"razorpay_live" | "razorpay_test" | "cod_only"`
- `razorpayEnabled`, `codEnabled`, `shiprocketEnabled`, `googleSignInEnabled` (`boolean`)
- `shippingMode`: `"manual_fulfilment" | "shiprocket"`
- `mediaMode`: `"local_assets" | "cloudinary"`

### `policies`
- `returnPolicy`, `warrantyPolicy`, `shippingPolicy` (`string`)

---

## 6. Example Minimal Business Config Snippet

```json
{
  "configId": "apex-electronics",
  "configVersion": 1,
  "businessName": "Apex Electronics",
  "legalName": "Apex Electronics Pvt. Ltd.",
  "tagline": "Enterprise Workstations & Verified Accessories",
  "description": "Authorized hardware partner serving Pune & Western Maharashtra.",
  "currency": "INR",
  "currencySymbol": "₹",
  "locale": "en-IN",
  "logoUrl": "/brand/apex-electronics/logo.svg",
  "logoDarkUrl": "/brand/apex-electronics/logo-dark.svg",
  "logoMarkUrl": "/brand/apex-electronics/logo-mark.svg",
  "faviconUrl": "/brand/apex-electronics/favicon.svg",
  "announcementText": "GST invoicing & pan-India delivery available",
  "announcementEnabled": true,
  "branch": {
    "branchId": "pune-hq",
    "branchName": "Apex Electronics — FC Road",
    "city": "Pune",
    "state": "Maharashtra",
    "pincode": "411004",
    "country": "India",
    "addressPlaceholder": "Shop 12, FC Road, Shivajinagar, Pune",
    "phonePlaceholder": "+91-98XXXXXXXX",
    "emailPlaceholder": "sales@apexelectronics.example",
    "hoursPlaceholder": "Mon–Sat, 10:00 AM – 8:00 PM",
    "gstPlaceholder": "27XXXXX1234X1Z5",
    "mapUrl": "",
    "verified": true
  }
}
```
*(See `./config/businesses/sarwadnya-computer.json` for a complete, ready-to-clone 310-line template including theme presets, homepage sections, hero slides, pricing/inventory defaults, features, and policies.)*

---

## 7. Managing Configuration in `/admin` (Dual-Mode Workflow)

1. **Edit via UI (`/admin -> Business Profile & Branding`)**:
   - Update brand identity, verified Chalisgaon contact details, policies, and upload light/dark/mark logos or favicon directly via the built-in Media Uploader.
   - Edit storefront colors, corner radii, and heading/body fonts in **Appearance & Theme** with real-time WCAG AA contrast checks.
2. **Export Sanitized JSON (`/admin -> Config JSON & Backups`)**:
   - Calls `GET /api/v1/config/export`. Downloads the live active config as `<configId>-config-v<version>.json` with zero secrets.
3. **Import JSON Safely (`POST /api/v1/config/import`)**:
   - Paste or upload a JSON file -> click **Preview Diff** (`dryRun: true`) -> review exact field changes -> choose **Merge** (updates provided fields) or **Replace** (replaces entire config) -> confirm **Apply Import**.
   - Any JSON containing secret-like keys (`secret`, `password`, `apiKey`, `token`, `mongodbUri`, etc.) is rejected with `400 CONFIG_SECRETS_FORBIDDEN`.
   - Every confirmed import automatically creates a restore snapshot first.
4. **Safe Reload from Disk JSON (`POST /api/v1/config/reload-json`)**:
   - Click **Preview Disk Reload** to inspect differences between the live DB config and `./config/businesses/<BUSINESS_CONFIG_ID>.json`. Only overwrites active DB config when you explicitly confirm (`confirm: true`), after saving an automatic backup.
5. **Restore Any Backup (`POST /api/v1/config/backups/:id/restore`)**:
   - One-click rollback to any prior version saved before an import, reload, or profile update.

---

## 8. Onboarding a New Business Without Touching Code

1. Duplicate `./config/businesses/sarwadnya-computer.json` to `./config/businesses/<new-shop-id>.json`.
2. Update `configId`, `businessName`, `legalName`, `branch`, `seo`, `theme`, `heroSlides`, and `policies`.
3. Add brand SVGs under `./public/brand/<new-shop-id>/` (or upload PNG/SVG logos in `/admin` after boot).
4. Set `BUSINESS_CONFIG_ID=<new-shop-id>` in `.env` (or Vercel Environment Variables).
5. Restart the app (`npm run dev` or redeploy) and claim `/admin` or set `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

---

## 9. Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| Online payment button missing at checkout | Intentional honest behavior when `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are unset and `MOCK_INTEGRATIONS_ENABLED=false`. Add Razorpay test/live keys in `.env` to activate online payments. |
| Config import rejected (`CONFIG_SECRETS_FORBIDDEN`) | Remove any key containing `secret`, `password`, `token`, `privateKey`, or `mongodbUri` from the JSON file; store secrets exclusively in `.env`. |
| Uploaded logos disappear after Vercel redeploy | Vercel serverless disks (`/tmp`) are ephemeral. Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` plus `MONGODB_URI` for durable cloud persistence. |
| `/admin` shows "Claim Owner Portal" locked | An admin account already exists. Sign in with the existing Super Admin email/username and password, or have another Super Admin issue a temporary password. |
| Server refuses to start in production | Check `JWT_SECRET` (must be >= 16 characters in `NODE_ENV=production`) and ensure `BUSINESS_CONFIG_DIR` points inside the workspace. |
