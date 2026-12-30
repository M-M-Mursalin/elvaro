# Implemented features

## Storefront
- Animated hero drop rail (drag, arrows, size picker), category tiles, shop-the-look with working hotspots, product grid with filters, collections, product rows, banners, brand story, gallery, newsletter, footer
- Header with mega menu, announcement bar, mobile menu, search overlay, wishlist, bag drawer
- Shop, category, collection and search pages with filters and sorting
- Product page: gallery and zoom, colour and size variants, live stock, reviews, related and recently viewed
- Quick view, quick add, comparison (up to 4), wishlist (saved to the account when signed in)
- Cart, coupons, automatic discounts, district-based delivery charge, tax, guest and signed-in checkout, confirmation, order tracking
- Journal, About, Contact form, FAQ, four policy pages, custom landing pages, 404
- English/Bengali switch for interface labels and for content where a Bengali field is filled in
- Reduced-motion support, SEO metadata, sitemap, robots, structured data

## Accounts
Register, email confirmation, sign in and out, password reset and change, profile, address book, order history, return/exchange/refund requests, wishlist.

## Admin
Dashboard and charts; reports with CSV export; orders with filters, status, courier, notes, printable invoices; returns; customers with segments, notes, blocking; messages; products with images, variants, SEO, duplicate; inventory with movement history; categories; collections; page builder; theme, header, footer and animation editor with live preview; drafts, publish, schedule, version restore; shop-the-look hotspot editor; journal; review moderation; media library; coupons; discounts; banners; popups; subscribers; delivery zones; store, tax, payment, notification, language and maintenance settings; staff, roles and permissions; activity log; data export.

## Security
Row Level Security on every table, permission checks on the server and in the database, prices and stock computed only in the database, payment results verified with the gateway, rate limiting, upload type and size checks, redirect and CSS-injection filtering.

# Limitations

- Hero and product imagery is original stand-in artwork, so it does not match the video's photography. Motion timing was estimated from a 360×640 recording.
- Pages the video does not show are new designs in the same style.
- Bengali is partial: many headings, account, form and error messages stay in English. The admin is English only.
- Nagad is not implemented; no refunds are sent automatically.
- Invoices are HTML (print to PDF from the browser), not generated PDFs.
- The data export is not a one-click restore.
- Newsletter campaigns are not sent from this system, and there is no unsubscribe page.
- Lighthouse performance scores and a screen-reader audit have not been run.
