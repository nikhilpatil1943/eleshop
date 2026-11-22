# Local Setup, Windows Development & Production Deployment Guide

## Prerequisites

- **Node.js 20 LTS or newer** (includes `npm`). Download from https://nodejs.org.
- **No Docker required.**
- **MongoDB Atlas (Optional for immediate local demo, Required for production)**:
  - When `MONGODB_URI` is left blank in `.env`, the backend automatically runs on an atomic local persistent JSON repository (`.data/sarwadnya-computer-db.json`) so you can run the complete application immediately on Windows.
  - When `MONGODB_URI` is set to your MongoDB Atlas SRV connection string, the backend connects automatically via Mongoose.

---

## 1. Quick Start on Windows (Single Command)

```powershell
# 1. Install all dependencies
npm install

# 2. Create your local environment file
copy .env.example .env

# 3. Initialize / seed the Sarwadnya Computer business configuration
npm run seed

# 4. Start both Backend REST API and React Frontend together on port 3000
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## 2. Running Backend & Frontend Separately (Optional)

If you prefer running the Express backend and Vite frontend in two separate terminals:

```powershell
# Terminal 1 — Standalone Express REST API on port 5000
npm run backend:dev

# Terminal 2 — Vite React Frontend on port 3000
npm run frontend:dev
```

---

## 3. Creating Your First Owner & Super-Admin Account (Secure Bootstrap)

No permanent plaintext admin password is stored anywhere in this repository.

1. Open the storefront at **http://localhost:3000**.
2. Click **Claim Owner Portal** in the top utility strip (or **Shop Admin Portal** in the footer).
3. Select the **Claim Owner** tab, enter your name, email, and a strong password (min 8 characters), and submit.
4. That account becomes `super_admin` and unlocks both the **Shop Admin Portal** and **Platform Super-Admin Portal**. The one-time claim endpoint locks automatically once claimed.
5. Alternatively, set `INITIAL_OWNER_EMAIL` and `INITIAL_OWNER_PASSWORD` in `.env` before running `npm run seed:reset`.

---

## 4. Configuring MongoDB Atlas & Razorpay Test Keys

Edit `.env`:

```env
NODE_ENV=development
PORT=3000
BUSINESS_CONFIG_ID=sarwadnya-computer

# Paste your MongoDB Atlas connection string:
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/sarwadnya_commerce?retryWrites=true&w=majority

# Generate a strong random JWT secret (32+ chars):
JWT_SECRET=replace_with_a_long_random_secret_string

# Razorpay Test Mode credentials (from Razorpay Dashboard -> Test Mode -> API Keys):
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
```

> **Note on Razorpay Test Mode**: Even before adding `rzp_test_` keys, the checkout provides an explicit **Razorpay Test Mode Simulator** that issues signed test payment references and runs real backend HMAC-SHA256 signature verification (`crypto.timingSafeEqual`). It is clearly labelled as Test Mode and never pretends to be a live charge.

---

## 5. Useful Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start unified full-stack server (Express API + Vite frontend) on port 3000 |
| `npm run backend:dev` | Start standalone Express backend API on port 5000 |
| `npm run seed` | Load Sarwadnya Computer business config & seed data (if uninitialized) |
| `npm run seed:reset` | Clean reset back to initial Sarwadnya Computer business config & sample inventory |
| `npm run test:acceptance` | Run the automated 12-point acceptance checklist against the live Express API |
| `npm run lint` | Run TypeScript strict type-checking (`tsc --noEmit`) |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm start` | Serve compiled production frontend + Express API (`NODE_ENV=production`) |

---

## 6. Troubleshooting

- **Port 3000 already in use**: Set `PORT=3005` in `.env` and restart `npm run dev`.
- **MongoDB Atlas IP whitelist error**: In MongoDB Atlas → Network Access, add your current IP address (or `0.0.0.0/0` for development testing). If Atlas is unreachable, the server logs a warning and falls back to the local JSON store so development is never blocked.
- **Resetting corrupted local test data**: Run `npm run seed:reset` or click **Reset Seed & Reload Business Config** in the Platform Super-Admin portal.
