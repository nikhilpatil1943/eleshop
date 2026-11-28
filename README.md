# Sarwadnya Computer — Production-Ready Multi-Portal MERN E-Commerce Platform

A configuration-driven, white-label computer and electronics retail platform built on the **MERN stack (MongoDB/Mongoose, Express.js, React, Node.js, TypeScript, Tailwind CSS, Zod)** for **Sarwadnya Computer (Chalisgaon, Maharashtra, India)**.

Designed with a refined **Midnight Sapphire** visual system, **strict three-portal URL separation**, **Dual-Mode Business Configuration (JSON + UI)**, **local/Cloudinary media uploads**, **Bulk CSV catalog operations**, **honest optional integrations**, and **Vercel deployment readiness**.

---

## Three Strictly Separated Portals

| URL Path | Portal | Audience & Access |
| :--- | :--- | :--- |
| **`/`** | **Customer Storefront** | Public shoppers. Zero links or mentions of staff/admin portals anywhere in header, menu, or footer. |
| **`/shop`** | **Shop Operations Portal** | Store owner, product/inventory/order/content managers, and staff (`noindex, nofollow`). |
| **`/admin`** | **Super Admin Portal** | Platform & business configuration governance (`super_admin` role only, `noindex, nofollow`). |

---

## Quick Start on Windows (PowerShell or Command Prompt)

### Prerequisites
- **Node.js 20 LTS+** (`node -v`)
- **npm 10+** (`npm -v`)

### 1. Install Dependencies
```powershell
npm install
```

### 2. Create `.env` from Template
```powershell
Copy-Item .env.example .env
```
*(In Command Prompt: `copy .env.example .env`)*

Out of the box, `.env.example` runs locally with:
- `BYPASS_OPTIONAL_ENV_CHECKS=true` (optional Razorpay, Shiprocket, Cloudinary, and Google keys are not required to boot)
- `MOCK_INTEGRATIONS_ENABLED=false` (honest mode: Cash on Delivery & Manual Fulfilment active; no fake online payments)
- Local atomic JSON storage when `MONGODB_URI` is empty

### 3. Run Locally
```powershell
npm run dev
```
Open:
- **Customer Storefront**: `http://localhost:3000/`
- **Shop Portal**: `http://localhost:3000/shop`
- **Super Admin Portal**: `http://localhost:3000/admin`

### 4. Production Build & Local Production Run
```powershell
npm run build
npm start
```

### 5. Run Automated Acceptance Suite
```powershell
npm run test:acceptance
```

---

## First-Time Super Admin Setup & Credential Rotation

Choose either method on a fresh installation:

1. **Via `.env` Bootstrap (Automated Once-Only)**:
   Set `ADMIN_USERNAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (min 8 chars) in `.env` before first boot. Once created, remove `ADMIN_PASSWORD` from `.env` and rotate your password in `/admin`.
2. **Via First-Run Claim Screen (Interactive)**:
   Leave `ADMIN_*` blank, navigate directly to `/admin` or `/shop`, and complete the one-time **Claim Owner Portal** form. Once claimed, the endpoint locks permanently.

> You can sign in to `/shop` or `/admin` using either your **Email** or **Username** plus Password.

---

## Connecting MongoDB Atlas (Recommended for Production & Vercel)

1. Create a free M0 cluster at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a database user with Read/Write permissions.
3. Under **Network Access**, allow your local IP (or `0.0.0.0/0` for Vercel serverless functions).
4. Copy the connection string into `.env` (or Vercel Environment Variables):
   ```env
   MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/sarwadnya_commerce?retryWrites=true&w=majority"
   ```
5. Restart the server—Mongoose automatically connects and persists all products, inventory balances, orders, users, audit logs, and config backups.

---

## Deploying to Vercel (Temporary Preview or Production)

This repository includes `vercel.json` and `api/index.ts` so the React SPA and `/api/*` Express backend deploy together in a single Vercel project.

### Step-by-Step Deployment
1. Push this repository to GitHub, GitLab, or Bitbucket.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Keep default Build settings (auto-detected from `vercel.json`):
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add **Environment Variables** in Vercel (**Project Settings -> Environment Variables**):
   - **Required**:
     - `NODE_ENV=production`
     - `JWT_SECRET=<generate a random 48+ character hex string>`
     - `MONGODB_URI=<your MongoDB Atlas URI>` *(strongly recommended—without it, Vercel uses ephemeral `/tmp` storage that resets on cold starts)*
   - **Recommended**:
     - `BUSINESS_CONFIG_ID=sarwadnya-computer`
     - `BYPASS_OPTIONAL_ENV_CHECKS=true`
     - `MOCK_INTEGRATIONS_ENABLED=false`
     - `ADMIN_USERNAME=admin`
     - `ADMIN_EMAIL=owner@yourdomain.com`
     - `ADMIN_PASSWORD=<strong temporary password>` *(remove after first login & password change)*
   - **Optional (Add When Ready)**:
     - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` *(for durable uploaded product & logo images on Vercel)*
     - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` *(activates real Razorpay checkout & webhooks)*
     - `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` *(activates live Shiprocket AWB dispatch)*
5. Click **Deploy**.
6. Verify live routes:
   - `https://<your-app>.vercel.app/` (Customer Storefront)
   - `https://<your-app>.vercel.app/shop` (Shop Operations Portal)
   - `https://<your-app>.vercel.app/admin` (Super Admin Portal)
   - `https://<your-app>.vercel.app/api/health` (API Health Check)

> **Local Uploads vs. Cloud Storage**: On local Windows/Linux servers, uploaded images are stored safely in `.uploads/<configId>/`. Back up `.uploads/` regularly. On Vercel serverless, configure `CLOUDINARY_*` so uploaded product photos and logos persist permanently across deployments.

---

## Documentation Index

- **[Business Configuration & White-Label Manual (`configuration.md`)](configuration.md)** — Full JSON schema, precedence rules, `.env` reference, UI/JSON dual-mode workflow, and onboarding new shops.
- **[Complete Platform Feature Catalog (`features.md`)](features.md)** — Detailed breakdown of Customer, Shop, Super Admin, Inventory, Pricing, Media, CSV, and Security features.
- **[Client Research & Verification Log (`docs/client-research.md`)](docs/client-research.md)** — Verified vs. unverified Sarwadnya Computer (Chalisgaon) details with confidence ratings.
- **[Architecture Guide (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)** — Modular backend/frontend/shared design.
- **[REST API Reference (`docs/API_REFERENCE.md`)](docs/API_REFERENCE.md)** — Complete `/api/v1/*` endpoints.

---

## Unverified Sarwadnya Business Details

All unconfirmed contact details (exact Chalisgaon street address, official phone/WhatsApp, support email, opening hours, GSTIN, and social links) are intentionally kept blank on the public storefront so nothing is fabricated. Confirm and publish them anytime in **`/admin -> Business Profile & Branding`**.
