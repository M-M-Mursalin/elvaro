import { f, opts, type Field } from "./fields";

const bn = (name: string, label: string, type: Field["type"] = "text") => [f(name, label, type), f(`${name}_bn`, `${label} (বাংলা)`, type)];
const head = [...bn("eyebrow", "Eyebrow"), ...bn("heading", "Heading"), ...bn("body", "Description", "textarea")];
const link = f("href", "Link");

export const SECTIONS: Record<string, { label: string; fields: Field[]; defaults: Record<string, unknown> }> = {
  hero: { label: "Hero — drop rail", defaults: { products: [], start: 0, dragLabel: "Drag the drop", showSizes: true }, fields: [
    f("products", "Products on the rail (in order)", "products"), f("start", "Product shown first (0 = first)", "number", { min: 0 }),
    ...bn("detailsLabel", "Details link text"), f("dragLabel", "Scrubber caption"), f("showSizes", "Show size picker", "boolean")] },
  categories: { label: "Category tiles", defaults: { heading: "Start with the fit.", tiles: [] }, fields: [...head, ...bn("linkLabel", "Link text"), f("linkHref", "Link"),
    f("tiles", "Tiles", "list", { itemLabel: "Tile", fields: [f("category", "Category", "ref", { ref: "categories" }), f("label", "Label"), f("image", "Image", "image")] })] },
  "shop-look": { label: "Shop the look", defaults: { heading: "Shop the look.", start: 0 }, fields: [...head, f("start", "Look shown first (0 = first)", "number", { min: 0 })] },
  "product-grid": { label: "Product grid", defaults: { heading: "A place for every fit.", source: "new", limit: 12, showFilters: true }, fields: [
    ...head, f("source", "Products", "select", { options: opts("manual", "new", "best", "featured", "sale", "category", "collection") }), f("products", "Manual selection", "products"),
    f("category", "Category (if source is category)", "ref", { ref: "categories" }), f("collection", "Collection (if source is collection)", "ref", { ref: "collections" }), f("limit", "Maximum", "number", { min: 1, max: 48 }), f("showFilters", "Show filter icons", "boolean")] },
  "product-row": { label: "Product row", defaults: { heading: "New arrivals.", source: "new", limit: 4 }, fields: [
    ...head, f("source", "Products", "select", { options: opts("new", "best", "featured", "sale", "category", "collection", "manual") }), f("products", "Manual selection", "products"),
    f("category", "Category", "ref", { ref: "categories" }), f("collection", "Collection (seasonal etc.)", "ref", { ref: "collections" }), f("limit", "Maximum", "number", { min: 1, max: 24 }), f("linkLabel", "Link text"), f("linkHref", "Link")] },
  collections: { label: "Featured collections", defaults: { heading: "Collections.", limit: 3 }, fields: [...head, f("limit", "How many", "number", { min: 1, max: 9 })] },
  banner: { label: "Promotional banner", defaults: { heading: "New collection." }, fields: [...head, ...bn("cta", "Button text"), link, f("image", "Image", "image")] },
  "image-text": { label: "Image and text / brand story", defaults: { heading: "Our story.", imageSide: "right" }, fields: [...head, ...bn("cta", "Link text"), link, f("image", "Image", "image"), f("imageSide", "Image side", "select", { options: opts("left", "right") })] },
  "rich-text": { label: "Text", defaults: { heading: "Heading", body: "Write here." }, fields: [...bn("heading", "Heading"), ...bn("body", "Text (## subheading, - list)", "textarea"), f("align", "Alignment", "select", { options: opts("left", "center") })] },
  gallery: { label: "Social gallery", defaults: { heading: "Seen in ELVARO.", images: [] }, fields: [...head, f("images", "Images", "list", { itemLabel: "Image", fields: [f("image", "Image", "image"), f("href", "Post link (https://)")] })] },
  newsletter: { label: "Newsletter", defaults: { heading: "First to the drop.", button: "Subscribe" }, fields: [...bn("heading", "Heading"), ...bn("body", "Description"), ...bn("button", "Button text")] },
  faq: { label: "FAQ", defaults: { heading: "Questions.", items: [] }, fields: [...bn("heading", "Heading"), f("items", "Questions", "list", { itemLabel: "Question", fields: [...bn("q", "Question"), ...bn("a", "Answer", "textarea")] })] },
  contact: { label: "Contact form", defaults: { heading: "Talk to us." }, fields: [...bn("heading", "Heading"), ...bn("body", "Description", "textarea")] },
  spacer: { label: "Spacer", defaults: { height: 64 }, fields: [f("height", "Height (px)", "number", { min: 0, max: 400 })] },
};

export const STYLE_FIELDS: Field[] = [
  f("background", "Background colour", "color"), f("textColor", "Text colour", "color"), f("paddingTop", "Space above (px, empty = theme)", "number", { min: 0, max: 300 }),
  f("paddingBottom", "Space below (px)", "number", { min: 0, max: 300 }), f("hideOnMobile", "Hide on phones", "boolean"), f("hideOnDesktop", "Hide on larger screens", "boolean"),
];
export const ANIM_FIELDS: Field[] = [
  f("reveal", "Section animation (empty = global)", "select", { options: opts("rise", "fade", "mask", "none") }), f("duration", "Duration (ms)", "number", { min: 0, max: 3000 }), f("delay", "Delay (ms)", "number", { min: 0, max: 2000 }),
];
export const PAGE_FIELDS: Field[] = [f("title", "Page title", "text", { required: true }), f("seoTitle", "SEO title"), f("seoDescription", "SEO description", "textarea")];

const color = (n: string, l: string) => f(n, l, "color");
const num = (n: string, l: string, min = 0, max = 2000) => f(n, l, "number", { min, max });
const fonts = opts("Montserrat", "Hind Siliguri", "Serif", "System");
const linkList = (name: string, label: string) => f(name, label, "list", { itemLabel: "Link", fields: [f("label", "Label"), f("href", "Link")] });

export const SETTINGS: Record<string, { label: string; fields: Field[] }> = {
  brand: { label: "Brand", fields: [f("name", "Brand name"), f("wordmark", "Wordmark text"), f("logo", "Logo image (replaces wordmark)", "image"), f("tagline", "Tagline"), f("ogImage", "Social sharing image", "image")] },
  theme: { label: "Theme", fields: [
    color("bg", "Page background"), color("surface", "Card background"), color("ink", "Text"), color("muted", "Muted text"), color("accent", "Accent"), color("button", "Button"), color("buttonText", "Button text"), color("line", "Borders"),
    f("fontHeading", "Heading font", "select", { options: fonts }), f("fontBody", "Body font", "select", { options: fonts }), num("headingWeight", "Heading weight", 100, 900), num("bodyWeight", "Body weight", 100, 900),
    num("heroSize", "Hero title size (desktop)", 24, 180), num("headingSize", "Section heading size", 18, 90), num("bodySize", "Body text size", 12, 20),
    num("container", "Container width", 960, 2200), num("gutter", "Side margin", 12, 96), num("sectionSpace", "Section spacing", 0, 240), num("borderWidth", "Border width", 0, 4), num("radius", "Corner radius", 0, 32),
    f("buttonShape", "Button shape", "select", { options: opts("pill", "square") }), f("cardStyle", "Product card layout", "select", { options: opts("floating", "boxed") }),
    f("imageRatio", "Product image ratio", "select", { options: [["9 / 10", "9:10"], ["1 / 1", "Square"], ["4 / 5", "4:5"], ["3 / 4", "3:4"]] }), f("imageFit", "Image fit", "select", { options: opts("contain", "cover") }), num("gridColumns", "Grid columns (desktop)", 2, 8),
    num("tabletHeroSize", "Tablet: hero size", 24, 130), num("tabletHeadingSize", "Tablet: heading size", 18, 70), num("tabletSectionSpace", "Tablet: section spacing", 0, 180), num("tabletGridColumns", "Tablet: grid columns", 2, 5),
    num("mobileHeroSize", "Phone: hero size", 24, 80), num("mobileHeadingSize", "Phone: heading size", 18, 48), num("mobileSectionSpace", "Phone: section spacing", 0, 120), num("mobileGridColumns", "Phone: grid columns", 1, 3)] },
  animation: { label: "Animation", fields: [
    f("enabled", "Animations on", "boolean"), num("duration", "Transition duration (ms)", 0, 2000), num("delay", "Start delay (ms)", 0, 1000), num("speed", "Speed multiplier", 0.25, 4), f("easing", "Easing", "select", { options: opts("smooth", "snappy", "gentle", "linear") }),
    f("reveal", "Scroll reveal type", "select", { options: opts("rise", "fade", "mask", "none") }), f("scrollEffects", "Scroll effects", "boolean"), f("smoothScroll", "Smooth scrolling (desktop)", "boolean"), f("pageTransition", "Page transitions", "boolean"),
    f("hover", "Product hover effect", "select", { options: opts("lift", "zoom", "none") }), f("floatProducts", "Gentle floating hero products", "boolean"), f("hotspotPulse", "Pulsing hotspots", "boolean"),
    num("heroAutoplaySeconds", "Hero auto-advance (s, 0 = off)", 0, 30), num("lookAutoplaySeconds", "Look auto-advance (s, 0 = off)", 0, 30)] },
  header: { label: "Header and navigation", fields: [
    num("height", "Header height (desktop, px)", 56, 160), f("sticky", "Sticky header", "boolean"), f("announcementEnabled", "Announcement bar", "boolean"), f("announcementText", "Announcement text"), f("announcementHref", "Announcement link"),
    linkList("utility", "Utility links"),
    f("nav", "Main navigation and mega menu", "list", { itemLabel: "Menu item", fields: [f("label", "Label"), f("href", "Link"), linkList("links", "Mega menu links"), f("image", "Mega menu image", "image"), f("imageHref", "Image link")] }),
    f("showSearch", "Search", "boolean"), f("showAccount", "Account", "boolean"), f("showWishlist", "Wishlist", "boolean"), f("showBag", "Bag", "boolean"), f("showLanguage", "Language switch", "boolean")] },
  footer: { label: "Footer and social", fields: [
    f("blurb", "Short description", "textarea"), f("columns", "Columns", "list", { itemLabel: "Column", fields: [f("title", "Title"), linkList("links", "Links")] }),
    f("social", "Social media", "list", { itemLabel: "Network", fields: [f("label", "Name"), f("url", "URL")] }), f("email", "Contact email"), f("phone", "Contact phone"), f("address", "Address"), f("legal", "Legal line"), f("bigWordmark", "Large wordmark", "boolean")] },
  store: { label: "Store and tax", fields: [f("currency", "Currency symbol"), f("taxEnabled", "Charge tax", "boolean"), num("taxRate", "Tax rate (%)", 0, 50), f("taxIncluded", "Prices already include tax", "boolean"), num("returnDays", "Return window (days)", 0, 90), f("defaultLocale", "Default language", "select", { options: [["en", "English"], ["bn", "বাংলা"]] }), f("sizeGuide", "Size guide", "textarea")] },
  payments: { label: "Payments", fields: [f("codEnabled", "Cash on delivery", "boolean"), f("codLabel", "COD label"), f("bkashEnabled", "bKash", "boolean"), f("sslcommerzEnabled", "SSLCommerz", "boolean"), f("nagadEnabled", "Nagad (adapter not yet implemented)", "boolean")] },
  notifications: { label: "Notifications", fields: [f("emailCustomer", "Email customers their order", "boolean"), f("emailAdmin", "Email me new orders", "boolean"), f("adminEmail", "Admin email")] },
  i18n: { label: "Languages", fields: [f("languageToggle", "Offer English / বাংলা", "boolean"), f("overrides", "Wording overrides", "list", { itemLabel: "Phrase", fields: [f("key", "Key (e.g. addToBag)"), f("en", "English"), f("bn", "বাংলা")] })] },
  maintenance: { label: "Maintenance", fields: [f("enabled", "Maintenance mode (visitors see a notice)", "boolean"), f("message", "Message", "textarea")] },
};
