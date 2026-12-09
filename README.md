# Pandian Store — Sivakasi Grocery, Vegetables, POS Billing & Local Delivery

A production-ready retail management, Point of Sale (POS), inventory ledger, credit/Udhar, and Sivakasi local delivery web application built with **React + Vite + TypeScript + Tailwind CSS + Firebase (Free Spark Plan: Authentication + Cloud Firestore) + Git Static Image Storage**.

> **Catalogue Note:** Pandian Store sells fresh vegetables, rice & grains, dals & pulses, spices & masalas, grocery essentials, personal care, and household products. Fruits are intentionally excluded from the default catalogue.

---

## Key Features

### Module A — Store Management & POS (`/admin`, `/pos`, `/delivery`)
- **Dashboard:** Live Firestore analytics (`Today`, `Yesterday`, `Last 7 Days`, `This Month`, `Custom Range`) showing sales, cash/UPI/card collected vs Credit/Udhar issued, expenses, estimated gross vs net profit, low/out-of-stock alerts, daily revenue charts, and best-sellers.
- **Fast POS Billing (`/pos`):** Instant English, Tamil (`தமிழ்`), Tanglish, and barcode search; weighted decimal quantities (`0.25 kg`, `0.5 kg`, `1.5 kg`, etc.) with automatic unit conversion (e.g., `0.5 kg` deducts `500 g` from gram-based inventory); authorized discounts; Cash, UPI, Card, Credit/Udhar, and Split payments inside atomic Firestore `runTransaction`; idempotency keys to prevent duplicate bills; 80mm thermal receipt & A4 invoice print/reprint.
- **Product & Multilingual Alias Management:** Add/edit/archive products, upload images to Firebase Storage, configure selling/stock units and conversion ratios, control online visibility, and manage English/Tamil/Tanglish search aliases.
- **Inventory & Ledger:** Physical vs reserved vs available stock tracking, mandatory reasons for manual adjustments/damage/wastage, cost valuation, and immutable `inventory_transactions` history.
- **Purchases & Suppliers:** Multi-item wholesale purchase entries that automatically update stock and private `product_costs`, plus supplier balance & payment tracking.
- **Customers & Credit / Udhar:** Quick customer creation in POS, customer credit limits, separate Udhar ledger (never counted as cash revenue until settled), partial settlements, and printable statements.
- **Returns & Cancellations:** Partial/full bill returns with condition tracking (`sellable` restock vs `damaged`/`expired` non-sellable isolation).
- **Staff & Role-Based Access Control:** `Owner`, `Manager`, `Billing Staff`, `Inventory Staff`, and `Delivery Staff`, enforced via Firebase Firestore Security Rules (`firestore.rules`) and Storage Security Rules (`storage.rules`).
- **Configurable Settings:** Store profile, logo, UPI ID/QR, optional GST/tax (disabled by default), Sivakasi delivery areas, fees, minimum order values, delivery slots, negative-stock policy, Phone OTP toggle, and default language.

### Module B — Customer Storefront & Local Delivery (`/`, `/shop`, `/cart`, `/checkout`, `/account`)
- **Mobile-First Storefront:** Pandian Store branding, English / தமிழ் UI switcher, responsive bottom navigation bar, and category browsing.
- **English / Tamil / Tanglish Search:** Normalized + phonetic Tanglish matching (e.g., `Tomato`, `தக்காளி`, `Thakkali`, `Thakali`, `Thakkalli` all locate Tomato).
- **Sivakasi Local Delivery Checkout:** Validates serviceable Sivakasi areas, enforces minimum order amount, calculates free delivery threshold, applies coupon codes, supports COD and UPI (marked `pending_verification` until staff confirms), and prevents duplicate order submissions.
- **Live Order Tracking & Stock Synchronization:** Pending orders check availability without silently consuming physical stock; confirming reserves stock (`reserved_stock`); cancelling releases reservations; delivering deducts physical stock exactly once.

---

## Project Structure

```text
src/
  components/    Reusable UI, charts, brand logo, auth guards & printable receipts
  contexts/      Auth, Language (EN/தமிழ்), StoreSettings, Cart & Toast providers
  layouts/       StorefrontLayout (mobile-first) & AdminLayout (role-filtered sidebar)
  lib/           Firebase client (auth, db, secondary staff auth helper)
  locales/       Structured English (en.ts) & Tamil (ta.ts) translations
  pages/         Storefront, Checkout, Account, POS, Admin, Inventory, Purchases, Reports & Delivery
  services/      Firestore transactional services & initial catalogue seeder
  styles/        Tailwind CSS & @media print rules (80mm thermal + A4)
  types/         TypeScript entity interfaces
  utils/         Currency rounding, unit conversions, Tanglish phonetic search, Git/image helper, roles & Zod schemas
public/assets/   Git-backed static storage for logo, product images & UPI QR codes
firestore.rules  Role-based Cloud Firestore security rules
firestore.indexes.json  Composite Firestore indexes
firebase.json    Firebase CLI project configuration
tests/           Vitest + React Testing Library unit, workflow & security tests
```

---

## Step-by-Step: How to Connect Firebase & Run the App

### 1. Create a Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Add project** (name it `pandian-store`).
2. Inside the project, register a **Web App** (`</>` icon in **Project Overview** → give it a nickname like `Pandian Store Web`).
3. Copy the `firebaseConfig` keys shown by Firebase (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

### 2. Enable Firebase Services in the Console
1. **Authentication:**
   - Go to **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable **Email/Password** (used to verify Mobile Number + Password logins for free on Spark).
   - Also enable **Phone** under **Sign-in method** for the OTP step during account registration (`/register`).
     - *Note on Firebase Spark Free Plan:* Live carrier SMS requires upgrading to Blaze (~₹6/SMS after 10/day). On the free Spark plan, you can test OTP cleanly by adding **Phone numbers for testing** under **Sign-in method → Phone**, OR uncheck **Require SMS OTP during Registration** in `/admin/settings` if you want direct Phone + Username + Password registration without Blaze SMS.
   - Once registered, logging in at `/login` and `/staff-login` only requires **Mobile Number + Password**.
   - Under **Settings → Authorized domains**, make sure `localhost` and your production Vercel/Firebase domain are listed.
2. **Cloud Firestore:**
   - Go to **Build → Firestore Database → Create database**.
   - Choose region **asia-south1 (Mumbai)** for lowest latency in Tamil Nadu, and start in production mode.
   - Go to the **Rules** tab and paste the contents of `firestore.rules`, then click **Publish** (or deploy via `firebase deploy --only firestore`).
3. **Image Storage via Git (100% Free Spark Plan — No Blaze Upgrade Required):**
   - Do **not** upgrade Firebase to Blaze for Firebase Storage.
   - Save product images inside `public/assets/products/` (e.g., `public/assets/products/tomato.jpg`) and store logos / UPI QR images inside `public/assets/store/`, commit to Git, and reference them as `/assets/products/tomato.jpg` or `/assets/store/upi-qr.png`.
   - Alternatively, picking a local photo in Product Management or Store Settings compresses it client-side for immediate preview/storage without paid cloud buckets.

### 3. Add Your Firebase Keys to `.env`
Copy `.env.example` to `.env` in `d:\pandian-store\.env`:
```env
VITE_FIREBASE_API_KEY=your-firebase-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your-messaging-sender-id
VITE_FIREBASE_APP_ID=your-firebase-app-id
```

### 4. Run Locally & Create the First Store Owner Account
1. Start the dev server:
   ```bash
   npm install
   npm run dev
   ```
2. Open the app, go to `/register`, and create your Store Owner account using **Name + 10-digit Mobile Number + Password**.
3. Open **Firebase Console → Firestore Database → Data → `users` collection → select your new user document** and edit the `role` field from `"customer"` to `"owner"`.
4. Sign in at `/staff-login` with that Owner account.
5. On the `/admin` Dashboard, click **"Load Starter Store Data"** once to populate all Pandian Store categories, 44 non-fruit grocery/vegetable products with English/Tamil/Tanglish aliases, units, suppliers, coupons, and Sivakasi delivery zones!

### 5. Create Staff Accounts
Once signed in as **Owner**, open `/admin/staff` and click **Create Staff Account** to onboard Managers, Billing Staff, Inventory Staff, and Delivery Staff directly without signing out of your Owner account.

### 6. Testing & Production Build
```bash
npm run typecheck
npm test
npm run build
```

### 7. Deploy to Vercel (or Firebase Hosting)
- **Vercel:** Push to GitHub (`.env` is gitignored), import in [Vercel](https://vercel.com), add all 6 `VITE_FIREBASE_*` environment variables in Project Settings, and deploy (`vercel.json` handles React Router SPA routing).
- **Firebase Hosting (alternative):** Run `npm run build` followed by `firebase deploy` (`firebase.json` is preconfigured).
