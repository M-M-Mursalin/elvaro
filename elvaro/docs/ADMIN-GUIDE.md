# Admin guide

## First sign-in

Run `npm run create-admin` (see README), sign in at `/login`, and open `/admin`.

## Do these first

1. **Settings > Store**: currency, tax, return window, size guide.
2. **Delivery zones**: charges for Inside Dhaka, nearby districts and everywhere else.
3. **Theme editor > Brand and Footer**: logo, contact details, social links.
4. **Products**: replace demo products and stand-in images.
5. **Shop the look**: upload model photos, click on each to place product hotspots.
6. **Pages**: review every policy page. They are templates, not legal advice.

## Editing the website

**Pages & builder** edits the homepage, content pages and new landing pages. Add, drag to reorder, duplicate, hide or
remove sections; each has Content, Style and Animation tabs. "Save as reusable" keeps a section for other pages.

**Theme editor** covers colours, fonts and sizes (desktop, tablet, phone), header, navigation and mega menu, footer and animation.

The preview shows your unpublished changes in desktop, tablet and phone widths.

- **Save draft** keeps changes private.
- **Publish** makes them live.
- **Schedule** publishes later. Saving again cancels the schedule, so schedule after your last edit.
- **Version history** restores an older published version into the draft; publish to apply it.

Products, categories, coupons, banners, popups and delivery zones are not drafted: saving them takes effect at once.
Use a product's *Draft* visibility, or a banner's start date, to hold something back.

## Orders

Status flow: pending, confirmed, processing, shipped, delivered, completed. Setting *cancelled* or *returned* puts stock
back and cannot be undone. Add courier and tracking code, internal notes, and print or download the invoice.

**Returns & refunds**: customers can request these on delivered orders. Send refunds from your bank, wallet or gateway
portal, then record the amount here and set the order's payment status. The system does not move money.

## Staff and roles

| Role | Access |
|---|---|
| Owner | Everything |
| Manager | Everything except staff accounts |
| Fulfilment | Dashboard, orders, customers |
| Editor | Dashboard, content, marketing, products |

Permissions can be changed per role in **Staff & roles**. Permissions are enforced by the database as well as the pages.
To remove someone's access choose "No staff access".

## Payments

Turn methods on in **Settings > Payments**. Online methods appear at checkout only when their credentials are set on the server.
