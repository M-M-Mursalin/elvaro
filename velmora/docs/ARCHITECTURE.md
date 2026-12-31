# Velmora showroom: architecture (Approach C, hybrid 3D)

## 1. System architecture

```mermaid
flowchart LR
  V[Visitor] --> N[Next.js on Vercel]
  A[Admin] --> N
  N -->|published snapshot, cached| R[get_published_site]
  N -->|server actions, admin session| D[(Postgres draft tables + RLS)]
  A -->|direct upload, admin session| S[(Supabase Storage)]
  D -->|publish_site| P[(releases)]
  R --> P
  V -->|images, models, video| S
```

The central rule: **the admin edits draft tables; visitors only read a published release.**
A release is one immutable JSON document built inside the database in a single transaction.
This gives draft/published states, a preview, rollback, and no half-saved site in public.

| Concern | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript strict |
| 3D | Three.js, React Three Fiber 9, Drei |
| Motion | GSAP for camera, curtain and tour timelines; Motion for DOM UI |
| Data | Supabase Postgres, Auth, Storage; `@supabase/ssr` |
| Forms | React Hook Form + Zod (same schema on client and server) |
| Styling | Tailwind CSS 4 with CSS variables filled from the theme |
| Admin state | Server components + server actions; Zustand only for the 3D editor |

Exact versions are pinned with a lockfile when implementation starts.

## 2. Folder structure

```
src/
  app/
    (site)/            layout.tsx, page.tsx, [slug]/page.tsx
      cart/, checkout/, order/[number]/   account/ (sign in, orders, addresses)
    api/payments/[provider]/{webhook,return}/route.ts
    api/cron/{expire-orders,send-emails}/route.ts
    preview/[[...slug]]/page.tsx      admin only, renders the draft
    admin/
      login/page.tsx
      (panel)/         layout.tsx + one folder per module (section 5)
    sitemap.ts, robots.ts
  proxy.ts             session refresh and /admin redirect
  features/
    showroom/          3D scene (section 6)
    fitting-room/      outfits, grid, curtain
    sections/          one renderer per section type + registry.ts
    commerce/          product-panel, cart-drawer, checkout, account
    payments/          provider.ts (interface), registry.ts, adapters/{cod,sslcommerz,bkash}.ts
    emails/            order templates, outbox sender
    admin/<module>/    forms, actions.ts, queries.ts
    publishing/        publish, preview, rollback
  lib/
    supabase/          browser.ts, server.ts
    snapshot/          schema.ts (Zod), load.ts (cached), urls.ts
    auth/              requireAdmin.ts, requireOwner.ts
    media/             validate.ts, process.ts, upload.ts
  components/ui/       shared controls
supabase/              migrations/, seed.sql, tests/
docs/
```

The public renderer takes a `Snapshot` as input and never queries tables itself.
Preview and live therefore run identical code.

## 3. Database schema

```mermaid
erDiagram
  environments ||--o{ lights : has
  environments ||--o{ camera_stops : has
  camera_stops ||--o{ camera_transitions : "from / to"
  environments ||--o{ bays : has
  environments ||--o{ portals : "links to others"
  bays ||--o{ placements : holds
  products ||--o{ placements : "shown in"
  categories ||--o{ products : groups
  environments ||--o{ outfit_collections : has
  outfit_collections ||--o{ outfits : contains
  outfits ||--o{ outfit_products : includes
  products ||--o{ outfit_products : "worn in"
  environments ||--o{ tour_steps : sequences
  pages ||--o{ page_sections : has
  page_sections ||--o{ section_media : uses
  media_assets ||--o{ section_media : ""
  media_assets ||--o{ products : "front / back"
  media_assets ||--o{ outfits : model
  releases ||--o{ release_media : protects
  media_assets ||--o{ release_media : ""
```

Single-row tables: `site_settings`, `theme`, `publish_state`.
Also: `admin_profiles`, `animation_settings`, `navigation_items`, `social_links`, `seo`, `media_folders`.

Design decisions:
- **Placement is separate from product**, so one garment can appear in several bays with its own position.
- **More showrooms** need only a new `environments` row; everything spatial hangs off it.
- **Integrity lives in the database:** one entry showroom, one home page, no live product without a photo,
  no camera or tour references across showrooms, no deleting media that a draft or release uses.
- **Money** is stored as integer minor units. The only currency is BDT (amounts in paisa).
- **Commerce data is live, presentation is published.** Price, stock, coupons, shipping and payment settings
  take effect on save. Names, photos, placement and layout wait for Publish.

Commerce relationships:

```mermaid
erDiagram
  products ||--o{ product_variants : has
  product_variants ||--o{ variant_option_values : "size, color"
  option_types ||--o{ option_values : lists
  option_values ||--o{ variant_option_values : ""
  product_variants ||--o{ variant_prices : "one BDT price"
  product_variants ||--o{ inventory : stock
  product_variants ||--o{ stock_movements : ledger
  carts ||--o{ cart_items : holds
  customers ||--o{ customer_addresses : has
  customers ||--o{ orders : places
  orders ||--o{ order_items : contains
  orders ||--o{ order_events : history
  orders ||--o{ payments : "paid by"
  orders ||--o{ refunds : ""
  orders ||--o{ shipments : ""
  coupons ||--o{ coupon_redemptions : ""
  orders ||--o{ shipment_events : tracked
```

## 4. Migrations and security

| File | Contents |
|---|---|
| `0001_core.sql` | types, admin roles, media |
| `0002_content.sql` | all content tables, constraints, indexes |
| `0003_publishing.sql` | releases, publish, rollback, reorder, pruning |
| `0004_security.sql` | grants and Row Level Security |
| `0005_storage.sql` | buckets and storage policies |
| `0006_commerce_catalog.sql` | tax, variants, prices, stock, districts, Dhaka shipping, coupons, providers |
| `0007_commerce_orders.sql` | carts, orders, payments, refunds, email outbox |
| `0008_commerce_functions.sql` | cart, totals, ordering, order status, payments, refunds |
| `0009_commerce_security.sql` | commerce grants and Row Level Security |

| Who | Can do |
|---|---|
| Visitor | call `get_published_site()`; download files in the public `media` bucket |
| Customer (signed in) | their own profile, addresses and orders |
| Editor | edit content, upload, publish, roll back |
| Owner | all of that, plus refunds, team management and pruning history |

Admin checks happen three times: `proxy.ts` (redirect), `requireAdmin()` in every server action,
and RLS in the database, which is the real boundary.

The tests (53 checks, including two buyers racing for the last item) passed on PostgreSQL 16 using a small
stand-in for Supabase's `auth` and `storage` schemas. They have **not** been run on a real Supabase project,
and the storage policies are not exercised.

## 5. Admin modules

| Route (`/admin/…`) | Manages | Notes |
|---|---|---|
| `dashboard` | counts, unpublished changes, release history | publish, preview, rollback |
| `showrooms` | environments, lights, portals | 3D editor |
| `showrooms/[id]/bays` | bays, placements | drag in 3D or type numbers |
| `showrooms/[id]/camera` | stops, transitions, tour | "save current view as stop" |
| `products`, `categories` | garments, options, variants, SKUs, prices | front/back upload with 3D preview, per color |
| `inventory` | stock by size and color | adjustments with reason, low-stock list |
| `orders` | filter by district and status, delivery updates | packing slip, COD collected, refunds |
| `customers` | profiles, history, contact, staff notes | |
| `shipping` | Inside and Outside Dhaka charges, free-over amount, delivery statuses | |
| `discounts` | coupons | percent, fixed, free shipping, limits, dates |
| `payments` | SSLCommerz, bKash, COD on/off, test/live, COD fee | transaction list |
| `tax` | VAT rate, included or added | |
| `outfits` | collections, outfits, linked products | drag to reorder |
| `animations` | timing, easing, on/off | replay button, reset to default |
| `appearance` | logos, colors, fonts, radius, spacing, responsive | contrast warning |
| `navigation`, `footer` | links, social, footer text | |
| `pages` | pages and sections | add, duplicate, hide, reorder |
| `media` | folders, upload, replace, delete | shows where a file is used |
| `seo` | defaults and per page/showroom | |
| `account` | password, team | team is owner only |

**Save** writes the draft. **Preview** opens `/preview`. **Publish** creates a release.
**Cancel** discards unsaved form edits. Two people editing the same record are detected by
comparing `updated_at`, so one cannot silently overwrite the other.

## 6. 3D components

```
<ShowroomExperience snapshot>
  <QualityProvider>                 device tier, DPR, reduced motion
  <Canvas>
    <CameraRig/>                    stops + transitions (GSAP, curved path)
    <Environment3D>                 procedural room, or uploaded GLB
      <Lights/>
      <Bay> <Rail/> <Garment/> </Bay>
      <Portal/>
    </Environment3D>
  </Canvas>
  <FittingRoom/>                    DOM: model photo, product grid, details
  <Curtain/>                        overlay; content swaps while closed
  <IntroUnzip/>                     jacket opening
  <HUD/>                            header, captions, progress
  <TourController/>                 runs tour_steps; visitor input takes over
  <FallbackGallery/>                no WebGL, or for screen readers
```

`Garment` is a slightly curved two-sided mesh: front photo on one face, back photo on the other,
transparency cut out. It can spin, but will look thinner side-on than a modelled garment.

Performance: load only the current showroom and neighbouring textures, cap pixel ratio, bake soft
shadows, render on demand when idle, and load the 3D bundle after the first paint. The target is
60 fps on a recent laptop and 30 fps or better on a mid-range phone, to be measured on real devices.

## 7. Media storage

- `media` (public): optimized files the site serves. `originals` (private): untouched uploads.
- Uploads go **straight from the browser to Supabase**, because Vercel functions cap request bodies at 4.5 MB.
- Path: `{kind}/{asset-uuid}/{version-uuid}.{ext}`. Files are never overwritten, so they cache for a year
  and old releases keep working after a "replace".
- Images are resized in the browser to WebP (longest side 2048 px) before upload.
- A file in `media` is reachable by anyone who has its URL, even before publishing. URLs are random.
- Delete the database row first; remove the storage object only if the database allows it.

Asset specification for your designer:

| Asset | Format |
|---|---|
| Garment front and back | transparent PNG/WebP, same canvas (1600×2000), hanger line at the same height |
| Outfit model | same camera, lighting and foot position for every outfit, 1600×2400, transparent preferred |
| Room model (optional) | GLB, under 8 MB, compressed textures |
| Fonts | WOFF2 with a web licence |

## 8. How each admin setting controls the frontend

| Admin setting | Stored in | Frontend effect |
|---|---|---|
| Site name, logos, favicon | `site_settings` | header, arch wall logo, browser tab |
| Intro image | `site_settings.intro_media_id` | unzip intro |
| Colors, radius, spacing, size | `theme` | CSS variables on `:root` |
| Fonts | `theme` | `@font-face` from uploaded WOFF2 |
| Header, footer | `site_settings`, `navigation_items`, `social_links` | header, mobile menu, footer |
| Responsive | `site_settings.responsive` | breakpoint, mobile field of view, pixel ratio |
| Wall, floor, wood, curtain color | `environments` | 3D materials |
| Exposure, lights | `environments`, `lights` | renderer and scene lights |
| Bay position, template, order | `bays` | where rails and tables stand |
| Camera position, target, FOV | `camera_stops` | what the visitor sees at each stop |
| Duration, easing, path | `camera_transitions` | that specific camera move; overrides `camera_move` |
| Tour order and pauses | `tour_steps` | the automatic walkthrough |
| Front/back photos | `products` | garment textures |
| Name, description, price | `products` | captions and detail panel |
| Bay, offset, scale | `placements` | exact spot of the garment |
| Model photo, button, order | `outfits` | fitting room |
| Linked products | `outfit_products` | grid beside the model |
| Curtain time | `outfits`, else `animation_settings` | outfit change |
| Animation on/off, timing | `animation_settings` | GSAP/Motion values; off means an instant cut |
| Page sections | `page_sections` | the matching section component |
| SEO | `seo` | metadata, Open Graph, canonical, robots |
| Enable toggles | `is_enabled` | left out of the next release; a disabled product can't be bought at once |
| Sizes, colors | `option_types`, `option_values`, `product_variants` | selectors in the 3D product panel |
| Color photos | `product_color_media` | garment texture changes with the color |
| Price, sale price | `variant_prices` | panel, cart, checkout (live) |
| Stock | `inventory` | sold-out and low-stock labels |
| Tax | `store_settings` | tax line |
| Delivery statuses | `delivery_statuses` | customer's order tracking timeline |
| Delivery | `shipping_methods` | charge chosen by the customer's district |
| Gateways, COD | `payment_providers` | checkout payment options |
| Coupons | `coupons` | discount line |

Visitors who ask their device for reduced motion get cuts and fades regardless of settings.

## 9. Vercel deployment

- One Vercel project connected to your Git repository; pull requests get preview deployments.
- Use a separate Supabase project for development so previews cannot alter production data.
- Variables are listed in `.env.example`. The secret key is now required: cart, checkout and payments run on the server.
- Cron jobs release unpaid stock every 5 minutes and send queued emails.
- The published snapshot is cached under the tag `site`; publish and rollback call `updateTag('site')`.
- Vercel's Hobby plan is for non-commercial use, so a brand site needs a paid plan.
- Security headers (CSP, frame and referrer policy) are set in `next.config.ts`.

## 10. Roadmap

| # | Milestone | Done when |
|---|---|---|
| 0 | Architecture and database (this delivery) | you approve it |
| 1 | App scaffold, admin and customer auth, admin shell | owner signs in; others are blocked |
| 2 | Media library | upload, replace, protected delete work |
| 3 | Products, variants, prices, inventory, outfits | a sellable product can be set up |
| 4 | Publish, preview, rollback | draft stays private; publish appears at once |
| 5 | 3D showroom, garments, lights | renders entirely from a release |
| 6 | Camera editor and tour | stops saved from the 3D view play back |
| 7 | Intro, curtain, fitting room, animation settings | compared side by side with the video |
| 8 | Cart, checkout, COD, shipping, coupons | a COD order works from the showroom |
| 9 | SSLCommerz and bKash | sandbox payments verified |
| 10 | Orders, tracking, customers, emails, refunds | full order lifecycle in admin |
| 11 | Appearance, navigation, footer, pages, SEO | every row in section 8 verified |
| 12 | Responsive, performance, accessibility | tested on real phones and desktop |
| 13 | End-to-end tests, deployment, final ZIP | clean build, README, checklist passed |

Each milestone is delivered as a ZIP of the whole project so far.

## 11. E-commerce

**Shopping in 3D.** Clicking a garment moves the camera to it and opens a product panel (color, size, price,
stock, Add to cart). The cart is a drawer over the showroom, so the visitor keeps their place. Each outfit
offers its linked products. The fallback gallery sells the same items without WebGL. Cart and checkout are
ordinary HTML pages using the same theme.

**Flow**

```mermaid
flowchart LR
  A[Add to cart] --> B[cart_set_item] --> C[quote_cart] --> D[place_order]
  D -->|COD| E[Pending: staff confirm]
  D -->|Online| F[Gateway] --> G[Server verifies] --> H[record_payment: confirmed]
  F -->|no payment in 30 min| I[cancelled, stock released]
```

- The browser sends variant IDs and quantities, never prices. `place_order` recalculates everything.
- Stock is reserved when the order is placed and deducted when it ships. Returns are restocked by hand.
- Totals: subtotal − discount + shipping + payment fee. Prices include tax. One coupon per order.
- Guests can order and track by private link. A verified account picks up earlier guest orders.
- The server needs to rate limit cart and checkout, and add bot protection to COD to curb fake orders.

**Payment adapters.** Each gateway implements `createSession(order)`, `verify(request)` (signature or the
gateway's validation API, never the browser redirect alone) and optionally `refund()`. Adding a gateway means
one adapter file, one row in `payment_providers` and its keys in Vercel. Admins switch gateways on and off;
**API keys are deliberately not editable in the admin panel.**

| Gateway | Needed from you |
|---|---|
| SSLCommerz | merchant account and sandbox credentials |
| bKash | merchant account and sandbox credentials |
| Cash on delivery | a courier that collects cash |

Adapters are written in milestone 9.

**Bangladesh setup.** District "Dhaka" gets the Inside Dhaka charge (this includes Savar and Keraniganj);
all other districts get Outside Dhaka. Phone numbers must be Bangladeshi mobile numbers.
Shipping methods and gateways start disabled. VAT starts at 0%: confirm the real rate with an accountant.

## 12. Assumptions and open items
- The video shows no clicks, so grid-selects-outfit, product panel and visitor navigation are assumptions.
- Fonts, exact colors and timings are estimates until better reference material arrives.
- Not included: carrier API labels, automated return requests, multiple languages.
- Before launch you need terms, privacy and returns pages, and a check of local tax and consumer rules.

## 13. Languages (English and Bengali)

- URLs are `/en/…` and `/bn/…`. A visitor's choice is remembered; first visits use the admin's default (English).
- **Editable content:** base columns are English, an `i18n` column holds Bengali (`0010_i18n.sql`).
  SEO titles and descriptions work the same way. Every admin editor gets English and Bengali fields.
- **Interface text:** `ui_strings`, edited under Admin → Languages.
- Nothing is machine-translated on save. Bengali interface text shows only once approved; the seeded
  Bengali is a draft for review. Missing content translations fall back to English.
- Orders keep the shopper's language and product names in both, for order pages and emails.
- Font: Noto Sans Bengali, self-hosted. Admin screens themselves are in English.
- Storefront pages built from here on must read both languages, including `hreflang` and database error messages.
- District Bengali names are added with checkout (milestone 8).

Media library (milestone 2): images are resized to WebP in the browser. Keeping untouched originals in the
private bucket is not implemented.

## 14. Catalogue admin (milestone 3)

- `src/lib/catalog.ts` describes each record type; one form and save path serves all of them.
- Variants save atomically through `save_variant()`; stock changes only through `adjust_stock()`.
- Visibility flags take effect on the site with the next publish (milestone 4). Price and stock are live.
- Bays and positions are entered as numbers here; the visual 3D editor comes with milestones 5 and 6.
- Tested: database rules and relationships, column names, form validation and the queries (through PostgREST).
  Not tested: clicking through the screens with a real Supabase sign-in.

## 15. Publishing and content (milestone 4)

- **Draft** is what the admin edits. **Publish** releases the whole site at once. Visitors read only the live release.
- **Unpublish now** (product, outfit, page) removes that item immediately without releasing other drafts.
  The whole site can also be taken offline. **Restore** makes an earlier release live; drafts, price and stock are unchanged.
- Preview (`/preview/en`, `/preview/bn`) renders the draft with the public renderer, for signed-in admins.
- Cache: publish, unpublish and restore call `updateTag("site")`; the cache also expires after 5 minutes.
  Next.js does not cache responses over 2 MB, so a very large catalogue will need the snapshot split.
- Only published products can be listed, added to a cart or ordered. Price and stock stay live.
- Owners and editors can publish; the database checks this on every call. Only owners can prune history.
- Page sections: hero, text, image, video, gallery, product grid, call to action. The 3D showroom section arrives in milestone 5.

Tests: `supabase/tests/` (database) and `tests/e2e_publishing.py` (real Next.js server and PostgREST, stand-in
login; content is edited through the API and publishing is done through the real admin forms).

## 16. Showroom (milestone 5)

- The home page opens on the 3D showroom, built entirely from the published release: bays, placements, camera
  positions and transition timing, lights, colors, outfits, curtain timing and the automatic tour.
- Admin: Showroom (colors, room size, cameras, lights, transitions, tour), Bays, Animations.
- A bay without a camera position gets one computed in front of it. No lights defined means built-in lighting.
- Garments are curved two-sided photo meshes. The room is generated in code; uploading a GLB room is not supported.
- Camera moves are straight tweens; curved camera paths are not implemented. Curtains and intro are CSS.
- Simple view is used without WebGL 2 or on very low-memory devices, and can be chosen by anyone.
- Add to cart stores a server cart. Viewing the cart, checkout and rate limiting come in milestone 8.
- Tested in headless Chromium with software rendering. Frame rate and real phones are untested.

## 17. Visual editor and visual upgrade (milestone 6)

- **Admin → Showroom editor:** orbit the draft showroom, save camera views, drag bays, adjust products,
  lights, materials, transitions, tour and intro. Save is one transaction (`save_showroom`), refuses to
  overwrite a newer save, and Cancel reloads the last saved state. Save & publish releases all site drafts.
- Visuals: drawn wood, plaster and stone textures (replaceable by uploads), image-based light, reflective floor,
  soft shadows frozen once the scene settles, cushioned two-sided garments, pleated curtain, fitting-room lighting.
- Intro: a quilted jacket mesh unzips in 3D, parts, and the camera glides to the entrance. Skippable.
- Quality: full on desktop; lower on narrow screens or slow frame rates; light mode (no shadows or reflections)
  without hardware graphics. `?lite` and `?hq` force either for checking.
- Tests: `tests/editor.mjs` runs with `MJS=tests/editor.mjs python3 tests/e2e_showroom.py`.

### Milestone 6.1 follow-up
- Header, footer and showroom controls stay hidden through the jacket and camera glide; only Skip shows.
- Quality tiers (`qualityTier`): high for capable desktops; medium for phones and tablets (no live shadows or
  reflections); low for weak phones, data-saver or software rendering. Drawing pauses when the 3D view is covered or off screen.
- Fixed: camera views, bays and lights added in the editor now appear in the preview before saving. Bays move live while dragged.
- `tests/editor_full.mjs` covers intro visibility and each editor function.

### Milestone 6 final verification (6.2)
- Fixed: tours wait for each transition's configured time; camera moves follow real time on slow frames;
  rotating the editor view over a bay no longer selects it.
- Added `tests/verify_intro.mjs` and `tests/verify_editor.mjs` (real mouse and keyboard input, reload checks).
- Results: database 80, showroom 16, editor 11 + 16 + 22, intro 15, publishing 14.
- Not covered: a real Supabase project, real phones or laptops, frame rate.

## 18. Commerce and customer accounts (milestone 7)

- Cart is a server cart keyed by an httpOnly cookie. Checkout is COD only; every total is calculated in the database.
- A registered customer's ID is the Auth user UUID (`0015`; old IDs in `customer_id_history`). Guests keep their own records.
  Email and phone are separate, optional customer fields. Orders still require both.
- Guest orders link to an account only one at a time: verified matching email, order number and mobile number.
- Session cookies are httpOnly; admin uploads use signed upload links.
- Sign-in code is in `src/features/account/actions.ts`; mobile OTP can be added there later.
- Abuse protection: rate limits, blocked phone numbers. Daily job `/api/cron/cleanup` (needs `CRON_SECRET`).
- Not included: online payment, order emails, refunds through a gateway (milestone 8); SMTP setup.

Tests: `tests/run_commerce.sh` uses the real Supabase Auth server and a capturing mailbox. Storage is a stand-in.
Results: commerce 56, showroom 16, editor 11 + 16 + 22, intro 15, publishing 14, database 82, migration 4.
Not covered: a hosted Supabase project, real email delivery, storage policies, real devices.

### 7.1: visitor tour could skip views
- Cause: the tour advanced on timers while the camera is drawn per frame. If drawing stalled, the next move replaced an unseen view.
- Reproduce: `MJS=tests/tour_repro.mjs python3 tests/e2e_showroom.py` (holds back frames for 3.5 s and 8 s). Fails on 7, passes on 7.1.
- Fix: each tour step waits until the scene reports the view was drawn. The editor's own tour preview is unchanged.
- No database change. Project status: Milestone 8 is on hold until real Supabase and guest COD tests are confirmed.
