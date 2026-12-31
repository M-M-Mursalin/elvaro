// Default site content. The seed copies this into the database; the app also falls back
// to it for any setting key that has not been published yet.
export const brand = { name: "ELVARO", wordmark: "ÉLVARO", logo: "", tagline: "Heavyweight essentials, made to be lived in.", ogImage: "/media/seed/look-marrow.webp" };

export const theme = {
  bg: "#EDE7DD", surface: "#E5DED2", ink: "#1B1616", muted: "#6F675F", accent: "#7A1521", button: "#1B1616", buttonText: "#F5F1EA", line: "#D5CCBE",
  fontHeading: "Montserrat", fontBody: "Montserrat", headingWeight: 800, bodyWeight: 400,
  heroSize: 104, headingSize: 46, bodySize: 14, container: 1440, gutter: 36, sectionSpace: 96, borderWidth: 1, radius: 0, buttonShape: "pill",
  cardStyle: "floating", imageRatio: "9 / 10", imageFit: "contain", gridColumns: 6,
  tabletHeroSize: 72, tabletHeadingSize: 38, tabletSectionSpace: 72, tabletGridColumns: 3,
  mobileHeroSize: 46, mobileHeadingSize: 30, mobileSectionSpace: 48, mobileGridColumns: 2,
};

export const animation = {
  enabled: true, duration: 450, delay: 0, speed: 1, easing: "smooth", reveal: "rise", hover: "lift",
  pageTransition: true, smoothScroll: true, loader: true, scrollEffects: true, hotspotPulse: true, floatProducts: false,
  heroAutoplaySeconds: 0, lookAutoplaySeconds: 6,
};

export const header = {
  height: 96, sticky: true, announcementEnabled: false, announcementText: "Free delivery in Dhaka over ৳10,000", announcementHref: "/shipping-policy",
  utility: [{ label: "Track order", href: "/track" }, { label: "Help", href: "/faq" }, { label: "Cash on delivery available", href: "/shipping-policy" }],
  nav: [
    { label: "Shop", href: "/shop", links: [{ label: "Hoodies", href: "/category/hoodies" }, { label: "Tees", href: "/category/tees" }, { label: "Bottoms", href: "/category/bottoms" }, { label: "Headwear", href: "/category/headwear" }, { label: "Accessories", href: "/category/accessories" }], image: "/media/seed/marrow-hoodie.webp", imageHref: "/collections/drop-03" },
    { label: "Drop 03", href: "/collections/drop-03", links: [], image: "", imageHref: "" },
    { label: "Pieces", href: "/collections", links: [], image: "", imageHref: "" },
    { label: "Lookbook", href: "/#lookbook", links: [], image: "", imageHref: "" },
    { label: "Atelier", href: "/about", links: [], image: "", imageHref: "" },
  ],
  showSearch: true, showAccount: true, showWishlist: true, showBag: true, showLanguage: true,
};

export const footer = {
  blurb: "Heavyweight essentials, designed in Dhaka.", bigWordmark: true,
  columns: [
    { title: "Shop", links: [{ label: "All pieces", href: "/shop" }, { label: "Collections", href: "/collections" }, { label: "Journal", href: "/blog" }] },
    { title: "Help", links: [{ label: "Track order", href: "/track" }, { label: "Shipping", href: "/shipping-policy" }, { label: "Returns & refunds", href: "/returns-policy" }, { label: "FAQ", href: "/faq" }, { label: "Contact", href: "/contact" }] },
    { title: "Company", links: [{ label: "About", href: "/about" }, { label: "Privacy", href: "/privacy-policy" }, { label: "Terms", href: "/terms" }] },
  ],
  social: [{ label: "Instagram", url: "https://instagram.com/" }, { label: "Facebook", url: "https://facebook.com/" }],
  email: "", phone: "", address: "Dhaka, Bangladesh", legal: "© ELVARO. All rights reserved.",
};

export const store = { currency: "৳", taxEnabled: false, taxRate: 0, taxIncluded: true, returnDays: 7, defaultLocale: "en", sizeGuide: "Measurements are in inches, taken flat.\nS — chest 44, length 27\nM — chest 46, length 28\nL — chest 48, length 29\nXL — chest 50, length 30\nXXL — chest 52, length 31" };
export const payments = { codEnabled: true, codLabel: "Cash on delivery", bkashEnabled: false, nagadEnabled: false, sslcommerzEnabled: false };
export const notifications = { emailCustomer: true, emailAdmin: true, adminEmail: "" };
export const i18n = { languageToggle: true, overrides: [] };
export const maintenance = { enabled: false, message: "We are restocking the studio. Back shortly." };

const s = (id, type, props = {}, extra = {}) => ({ id, type, hidden: false, props, style: {}, animation: {}, ...extra });
export const home = {
  title: "Home", seoTitle: "ELVARO — Heavyweight essentials", seoDescription: "Premium hoodies, tees, bottoms and accessories. Delivered across Bangladesh.",
  sections: [
    s("hero", "hero", { products: ["marrow-sweatpant","washed-tee","marrow-hoodie","bone-hoodie","curb-crew","night-cargo","garage-cap"], start: 3, detailsLabel: "View details", dragLabel: "Drag the drop", showSizes: true }),
    s("fit", "categories", { eyebrow: "Shop by category", heading: "Start with the fit.", linkLabel: "View all", linkHref: "/collections",
      tiles: [{ category: "hoodies", image: "/media/seed/bone-hoodie.webp", label: "Hoodies" }, { category: "tees", image: "/media/seed/bone-tee.webp", label: "Tees" }, { category: "bottoms", image: "/media/seed/marrow-sweatpant.webp", label: "Bottoms" }, { category: "headwear", image: "/media/seed/garage-cap.webp", label: "Headwear" }] }),
    s("look", "shop-look", { eyebrow: "The lookbook · Drop 03", heading: "Shop the look.", body: "Five looks, styled head to toe. Tap a pin to shop the piece.", start: 1 }, { style: { paddingTop: 44, paddingBottom: 32 } }),
    s("grid", "product-grid", { eyebrow: "Drop 03 · Winter 26", heading: "A place for every fit.", source: "manual", products: ["marrow-hoodie","bone-hoodie","washed-tee","marrow-crew","night-cargo","garage-cap","bone-tee","marrow-sweatpant","curb-crew","bone-sweatpant","marrow-cap","canvas-tote"], limit: 12, showFilters: true }),
    s("featured", "collections", { eyebrow: "Featured", heading: "Collections.", limit: 3 }),
    s("new", "product-row", { eyebrow: "Just landed", heading: "New arrivals.", source: "new", limit: 4, linkHref: "/shop?sort=new" }),
    s("story", "image-text", { eyebrow: "The atelier", heading: "Cut heavy. Worn often.", body: "We make a small number of pieces and keep working on them. Dense fleece, ribbed cuffs that recover, and colours that sit together.", image: "/media/seed/look-marrow.webp", cta: "About ELVARO", href: "/about", imageSide: "right" }),
    s("best", "product-row", { eyebrow: "Most worn", heading: "Best sellers.", source: "best", limit: 4, linkHref: "/shop?sort=popular" }),
    s("season", "banner", { eyebrow: "Winter 26", heading: "The Marrow Edit.", body: "One colour, head to toe.", cta: "Shop the edit", href: "/collections/marrow-edit", image: "/media/seed/marrow-crew.webp" }),
    s("social", "gallery", { eyebrow: "Social", heading: "Seen in ELVARO.", images: ["look-bone","look-curb","look-marrow","look-sand","look-white"].map((n) => ({ image: `/media/seed/${n}.webp`, href: "" })) }),
    s("news", "newsletter", { heading: "First to the drop.", body: "One email when something new lands. Nothing else.", button: "Subscribe" }),
  ],
};

const page = (title, sections) => ({ title, seoTitle: `${title} — ELVARO`, seoDescription: "", sections });
const text = (id, heading, body) => s(id, "rich-text", { heading, body });
export const pages = {
  about: page("About", [s("a1", "image-text", { eyebrow: "The atelier", heading: "Fewer pieces, made properly.", body: "ELVARO is a fashion label based in Dhaka. We design heavyweight essentials in small drops.", image: "/media/seed/look-bone.webp", imageSide: "right", cta: "Shop", href: "/shop" })]),
  contact: page("Contact", [s("c1", "contact", { heading: "Talk to us.", body: "Questions about sizing, an order or a return — send a message and we will reply by email or phone." })]),
  faq: page("FAQ", [s("f1", "faq", { heading: "Questions.", items: [
    { q: "How long does delivery take?", a: "Usually 1–2 days inside Dhaka and 3–5 days outside Dhaka." },
    { q: "Can I pay on delivery?", a: "Yes. Cash on delivery is available at checkout." },
    { q: "How do exchanges work?", a: "Request an exchange from your account within 7 days of delivery. Items must be unworn with tags." },
    { q: "Where is my order?", a: "Use Track order with your order number and phone number." }] })]),
  "shipping-policy": page("Shipping policy", [text("s1", "Shipping policy", "We deliver across Bangladesh.\n\n## Charges\nThe delivery charge for your district is shown at checkout before you place the order.\n\n## Timing\nInside Dhaka: 1–2 working days. Outside Dhaka: 3–5 working days.\n\n## Failed delivery\nOur courier will call the number on the order. Please keep it reachable.")]),
  "returns-policy": page("Return and refund policy", [text("r1", "Returns and refunds", "You can request a return, exchange or refund within 7 days of delivery.\n\n## Condition\nItems must be unworn, unwashed and have their tags.\n\n## How\nSign in, open the order and choose Request return, or contact us with your order number.\n\n## Refunds\nApproved refunds are sent to your original payment method or mobile wallet.")]),
  "privacy-policy": page("Privacy policy", [text("p1", "Privacy policy", "This is a starting template. Have it reviewed for your business before launch.\n\n## What we collect\nName, contact details, delivery address and order history.\n\n## Why\nTo deliver your orders, provide support and, if you opt in, send news.\n\n## Sharing\nOnly with delivery and payment providers who need it to complete your order.\n\n## Your choices\nAsk us to correct or delete your data at any time.")]),
  terms: page("Terms and conditions", [text("t1", "Terms and conditions", "This is a starting template. Have it reviewed for your business before launch.\n\n## Orders\nAn order is accepted once we confirm it. We may cancel orders affected by pricing or stock errors.\n\n## Prices\nPrices are in Bangladeshi taka.\n\n## Law\nThese terms are governed by the laws of Bangladesh.")]),
};

export const content = {
  ...Object.fromEntries(Object.entries({ brand, theme, animation, header, footer, store, payments, notifications, i18n, maintenance }).map(([k, v]) => [`setting:${k}`, v])),
  "page:home": home,
  ...Object.fromEntries(Object.entries(pages).map(([k, v]) => [`page:${k}`, v])),
};
