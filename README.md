# Field & Fern

A React + Vite storefront for a Pakistani garden-supply retailer. Field & Fern is the working store name. Greeno is a brand in the catalog. The storefront uses Vite SSR with a Node server, and Supabase handles authentication, persistence, media storage, and transactional commerce.

## Set up Supabase

1. Create a Supabase project. Open **SQL Editor**, create a new query, paste the entire [supabase/schema.sql](supabase/schema.sql) file, and run it once on the fresh project. The script runs as one transaction.
2. From the project's API settings, copy the project URL and public anon key. Copy .env.example to .env in the project directory and put those values in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. The Supabase publishable key also works in the anon-key variable. Keep the service role key in Supabase.
3. In **Authentication → URL Configuration**, set **Site URL** to the canonical deployed HTTPS origin. Add the exact URLs ending in /account and /account/reset for the deployed origin and for http://127.0.0.1:5173 during development. Enable the email provider and configure delivery for production verification and recovery messages.
4. Run the site and register at /account. Open the verification message. In **Authentication → Users**, find that verified email and copy the **User UID**.
5. In **SQL Editor**, run the following statement with that exact UID. The result should contain one row. Refresh /admin while signed in to the promoted account.

```sql
update public.profiles
set role = 'admin'
where id = 'REPLACE-WITH-THE-VERIFIED-USER-UID'::uuid
returning id, role;
```

6. Open **Admin → Settings** to set the name, logo, contact details, WhatsApp, shipping rates, homepage copy, and SEO defaults. The initial PKR 250 shipping charge is a setup value. Verify your rate before taking orders.
7. Under **Admin → Products**, open Greeno Lawn Fertilizer – 2kg. Upload the original packaging photograph, enter the approved price and available quantity, and select **Published**. The SQL seed creates this product as a draft. Add application directions from approved packaging if available.

## Run locally

Use Node 20.19 or later.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Open http://127.0.0.1:5173. Restart the app after changing environment values. Without Supabase the local preview includes a read-only Greeno listing, category photos, and sample journal articles. Checkout, accounts, the newsletter, and admin operations require the database connection.

```powershell
npm run typecheck
npm test
npm run build
npm start
```

## Deploy and index

### Vercel

Import the repository and use the folder that contains `package.json` and `vercel.json` as the **Root Directory**. The repository configuration selects Express and packages the Vite client assets with the SSR renderer. The function serves compiled CSS and JavaScript from `/assets/` with immutable caching. Leave **Output Directory** at its default.

Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SITE_URL` in the project's **Environment Variables** for Production and any enabled Preview deployments. Use the public Supabase key and the canonical HTTPS store URL. Add the production `/account` and `/account/reset` callback URLs in Supabase Auth. Push the updated repository to the connected branch to create a fresh deployment, then open the new deployment URL.

### Other Node hosts

Deploy to a Node-capable host with the project files, built output, and dependencies. Run npm ci, npm run build, and npm start. The build compiles the public Vite environment values into the client and server bundles. Set VITE_SITE_URL to the canonical HTTPS origin before building. The server binds to PORT or 5173. Put it behind your host’s HTTPS proxy.

The Node server renders catalog and journal HTML for each request using public Supabase access. It returns route-specific metadata, JSON-LD, canonical URLs, and proper 404 responses. New publications and active products become available without another deployment. The same server serves /sitemap.xml and /robots.txt. Configure Google Search Console with the canonical host, optionally set VITE_GOOGLE_SITE_VERIFICATION, and submit /sitemap.xml. For GA4, set VITE_GA_MEASUREMENT_ID to your public G- identifier. Merchant Center can use the merchant feed at /merchant.xml once the store and its products are configured. Set the Pakistan shipping and returns policies in Merchant Center using the store’s actual terms.

## Commerce and permissions

Checkout uses PostgreSQL RPCs as the trusted server boundary. The browser sends quantities, delivery details, a retry token, and the total the customer accepted. The database verifies current product prices, coupons, shipping, and stock. Inventory changes and order records commit in one transaction. Cancellation uses a separate admin RPC that restores stock once and prevents reopening a cancelled order. Payment is Cash on Delivery. The order model records payment method separately from payment status for future gateway work.

RLS protects customer and staff data. Customer profile edits grant access to the name column only. Verify admin access with a separate customer account. Drafts and scheduled posts are filtered at the database level. Storage buckets serve uploaded retail photographs by URL, while uploads, replacement and deletion require admin access. Keep private material out of these media buckets. Product removal is implemented as archival so order item references remain valid. A customer can review a product after a delivered order. Admin approval makes that review public.

The glass transition fragments a viewport snapshot over the prepared route. The animation uses a mobile fragment budget, falls back to translucent shards if a snapshot is unavailable, and respects reduced motion. Filters and same-page interactions use regular state updates.

## Verification

npm test runs the schema and security checks against an embedded PostgreSQL engine with stubbed Supabase Auth and Storage objects. It covers public publication rules, price validation, order replay, stock restoration, customer isolation, roles, storage writes, and cart persistence. It also checks server-rendered product and article output with a local fixture API. Confirm email delivery, real Storage uploads, guest and account COD orders, draft preview and publishing, and stock locks using two sessions in your Supabase project before going live.

## Photography

The built-in imagegen tool generated the landscape and category photography. The landscape is saved as `public/images/garden.webp` and `public/images/garden-small.webp`. The four category crops are `lawn.webp`, `soil.webp`, `seeds.webp`, and `tools.webp` in the same directory. Upload the original Greeno package through the admin gallery.

- **Landscape prompt** — Photorealistic natural editorial garden photography for a premium garden supply storefront hero. Wide landscape photograph 3:2, a beautifully maintained lush green lawn curving into dense sculptural garden beds with native shrubs, tall ornamental grasses, small white flowers, and irregular pale stone stepping slabs on right. Late afternoon light, rich forest greens, sophisticated botanical garden magazine art direction, tactile and realistic. Eye-level low landscape view, depth and layers, no people, no product packaging, no text or watermark.
- **Category prompt** — Photorealistic gardening magazine photography asset sheet, 2 by 2 grid with perfectly straight equal quadrants, no gutters or overlays. Each quadrant is a separate distinct photograph aligned to exact horizontal and vertical center boundaries for cropping. TOP LEFT: close-up of lush deep green lawn blades with sunlight. TOP RIGHT: gardener's hands gently holding crumbly dark garden soil over a bed. BOTTOM LEFT: young vegetable seedlings sprouting in terracotta pots. BOTTOM RIGHT: vintage hand trowel and pruning shears resting on weathered wood beside gardening gloves. Earthy natural light, rich premium tones, no text, logos or packaging.

