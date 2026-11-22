# Sarwadnya Computer — Business Configuration Package

This folder holds the complete, white-label business configuration, brand SVG assets, and demonstration seed data for **Sarwadnya Computer (Chalisgaon, Maharashtra, India)**.

## Folder Contents

- `store.config.json` — Business profile, theme tokens & presets, homepage section visibility/ordering, pricing/tax/inventory rules, platform vs. shop feature flags, and integration mode settings.
- `seed-data/catalog.json` — Initial categories, brands, dynamic category specification form templates, multi-variant demonstration products (including In Stock, Low Stock, Out of Stock, Draft, and Archived examples), promotional campaigns, coupons, and sample verified reviews.
- `brand/logo.svg` — Primary horizontal vector logo for light surfaces.
- `brand/logo-dark.svg` — Dark-surface horizontal vector logo.
- `brand/logo-mark.svg` — Compact square icon mark.
- `brand/favicon.svg` — Browser tab favicon.

## Loading or Resetting This Configuration

```bash
# Load configuration and seed data if database is empty
npm run seed

# Perform a clean reset back to Sarwadnya Computer defaults
npm run seed:reset
```

## Reusing This Platform for Another Computer Shop

1. Duplicate `business-configs/sarwadnya-computer/` to `business-configs/<new-shop-slug>/`.
2. Replace the SVG assets in `brand/` and mirror them to `public/brand/<new-shop-slug>/`.
3. Update `store.config.json` with the new shop's name, city, verified address/contact/GSTIN, default theme preset, and feature settings.
4. Set `BUSINESS_CONFIG_ID=<new-shop-slug>` and the shop's dedicated `MONGODB_URI` in `.env`.
5. Run `npm run seed` and start the server (`npm run dev` or `npm start`) — zero React or backend code edits required.

## Unverified Placeholder Details Requiring Confirmation Before Go-Live

- Exact street address in Chalisgaon, Maharashtra
- Official business phone / WhatsApp number
- Official support email address
- Verified GSTIN & legal entity name
- Store opening hours & holiday schedule
- Official social media handles (Instagram, Facebook, YouTube)
- Final return, warranty, and shipping policy wording
