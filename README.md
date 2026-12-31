# Pharmacy In-Store Ordering App

Customers scan a QR code at the store, browse the catalog, add items to a bucket, and place an **in-store order** (self pickup). Staff manage orders from an admin dashboard. When an order is marked **collected**, the customer gets a **digital receipt** and a **greeting message** on WhatsApp.

## Customer flow

1. Scan the store QR code → opens `/` (catalog).
2. Add products to the bucket (`/bucket`). Tap a coupon card to apply it (Blinkit-style). Use the **Find medicine** button in the catalog for product suggestions.
3. Enter name + WhatsApp number (auto-filled next time), choose payment (Cash / UPI / Card, paid at the counter), apply a coupon or loyalty points, optionally upload a prescription photo with AI reading, place order.
4. Order status page (`/order/:id`) shows the token number and the **4-digit pickup code**. Updates live from the admin dashboard.
5. When the counter marks the order **ready**, a pickup reminder is sent on WhatsApp (when Sent is configured).
6. After collection (staff verifies the pickup code): digital receipt + greeting message on WhatsApp, shown on the order page with Copy and Print buttons.
7. `/orders` shows past orders and the loyalty points balance (1 point per ₹10 paid; 100 points = ₹10 off in the bucket).

## Admin dashboard

Open `/admin` and enter the store passcode. Each store has its own dashboard and data. Owners manage stores from `/superadmin`.

- **Overview** — today's orders, sales, orders in progress, ready at counter, collected today, stock alerts, **7-day sales chart**, **top products**, and an **AI daily summary** (copy button).
- **Orders** — filter/search orders, confirm → preparing → ready at counter → verify pickup code & mark collected, cancel/reopen. Shows risk flags from the smart order check, prescription photos, and a **Print receipt** button. WhatsApp receipt/greeting buttons stay available as fallback.
- **Products** — add, edit, delete products, change price/stock/stock quantity/badge/image, **Write with AI** for descriptions, **Bulk import** products from CSV (file or paste).
- **QR Code** — generate and download a printable QR poster for the storefront link.
- **Settings** — store name, tagline, WhatsApp number, automatic discount %, demo reset.
- New orders play a short chime in the dashboard (Sound on / Muted toggle in the header).

## AI automations

The app uses [BytePlus ModelArk](https://www.byteplus.com/) (OpenAI-compatible chat completions API) when these env vars are set in Vercel:

- `ARK_API_KEY`
- `ARK_BASE_URL` (for example `https://ark.ap-southeast.bytepluses.com/api/v3`)
- `ARK_MODEL` (use a vision-capable model for prescription reading)

AI features (server endpoint: `api/ai.js`):

- **Catalog assistant** — customer types a symptom or item; AI suggests products from the catalog and adds them to the bucket with one tap.
- **Prescription reading** — customer uploads a prescription photo and taps Read with AI; AI lists readable medicines and suggests matching catalog items for confirmation.
- **Product descriptions** — Write with AI in the product form.
- **Daily summary** — AI summary for the owner.
- **WhatsApp order messages** — order received, ready for pickup and collected (receipt + greeting) are sent automatically through Sent when `SENT_API_KEY` is set. Without keys, manual one-tap WhatsApp buttons and previews are shown.

Every AI feature has a built-in fallback (catalog keyword matching, template descriptions, template summary) when keys are not set, so nothing breaks in demo mode. AI suggestions are never medical advice; the pharmacist confirms every order.

## WhatsApp messages (Sent)

- Automatic sending uses [Sent](https://lp.sent.dm) (WhatsApp API). Add these env vars in Vercel:
  - `SENT_API_KEY`
  - `SENT_PROJECT_ID`
  - `SENT_TEMPLATE_COLLECTED` (optional template name; uses `{{message}}` variable)
- Messages sent: order received (on placement), ready at counter (on ready), receipt + greeting (on collected).

## Owner console (super admin)

Open `/superadmin` and enter the owner passcode.

- Set `SUPER_ADMIN_KEY` in Vercel. The default is `super123` when not set.
- The owner creates stores: store name, staff passcode and a paid plan. There is no free plan.
- Plans (paid): Starter ₹499 (30 days), Growth ₹999 (90 days), Pro ₹1999 (365 days). Renewals extend the expiry date and add to the paid total.
- Each store has its own products, orders, settings and QR link at `/s/<slug>`.
- Store staff log in at `/admin` with the store's own passcode. Expired or suspended stores cannot take orders and cannot open the dashboard.

## Store staff passcode

Set per store by the owner. The legacy `ADMIN_KEY` is no longer used in multi-store mode.

## Backend / demo mode

- API routes live in `api/` (Vercel serverless functions + Supabase: tables `stores`, `products`, `cart_items`, `orders`, `order_items`, `settings`).
- When the backend is not reachable (or the products table is empty), the app runs in **demo mode**. Products, cart, orders and settings are saved in the browser's localStorage, so the full customer + admin + owner flow works locally. Demo owner passcode: `super123`. Demo stores: Brew & Bloom Cafe (`/brew-bloom-cafe`, passcode `admin123`) and Spice Route Restaurant (`/spice-route-restaurant`, passcode `admin456`). Demo data is for cafe and restaurant (food) only.
- **Database upgrade:** run `supabase/upgrade.sql` once in the Supabase SQL Editor to add the `stores` table, `store_id` on products/cart_items/orders/settings, and `stock_qty` on products plus `coupon_code`, `pickup_otp`, `prescription_image`, `risk_flag`, `points_earned`, `points_used`, `whatsapp_sent_at` on orders. Until then the API keeps working on the old schema and skips those extra fields.

## Install as an app (PWA)

`public/manifest.webmanifest` and `public/sw.js` make the customer storefront installable. The service worker is registered only in production builds (`npm run build`), with a network-first strategy and a cached catalog page for offline opening.

## Run locally

```bash
npm install
npm run dev       # frontend at http://localhost:5173 (admin at /admin)
npm run build     # typecheck + production build
```

## Not included yet

- Real SMS/OTP login (the name + phone are remembered on the device instead).
- Staff roles beyond one passcode per store, and Hindi/other language UI.
- WhatsApp inbound replies (AI answering customer questions on WhatsApp needs a Sent webhook + public URL).
