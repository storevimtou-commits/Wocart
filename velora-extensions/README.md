# Velora Élégance extensions

Our own Wocart extensions, kept outside Wocart's code so Wocart updates can be
pulled without conflicts.

## order-photos

A dashboard page, **Orders with photos** (`/ext/order-photos`), that lists the
orders with each line's product photo, colour/size and quantity. It is
dashboard-only: it reads the store's own order API as the signed-in member
(permission `orders:read`), so the API server and the database are untouched.

## Building the dashboard with them

Wocart Cloud uploads its own dashboard build on every update, which removes
these pages. After each update, rebuild and redeploy the dashboard:

```bash
npm ci --ignore-scripts
npm run extensions -- add @wocart/studio          # keep the Design studio
npm run extensions -- add ./velora-extensions/order-photos
DEPLOY_TARGET=vercel PUBLIC_API_URL=https://api.velora-elegance.site \
  npm run build --workspace codflow-client-astro
# then deploy cod-client-astro/.vercel/output to the Vercel project codflow-4a5339ab-dash
```
