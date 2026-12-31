export type Locale = "en" | "bn";
const dict = {
  search: ["Search", "খুঁজুন"], account: ["Account", "অ্যাকাউন্ট"], wishlist: ["Wishlist", "পছন্দের তালিকা"], bag: ["Bag", "ব্যাগ"], menu: ["Menu", "মেনু"], close: ["Close", "বন্ধ"],
  addToBag: ["Add to bag", "ব্যাগে যোগ করুন"], buyNow: ["Buy now", "এখনই কিনুন"], soldOut: ["Sold out", "স্টক শেষ"], selectSize: ["Select a size", "সাইজ বেছে নিন"], size: ["Size", "সাইজ"], color: ["Colour", "রং"], sizeGuide: ["Size guide", "সাইজ গাইড"],
  quickView: ["Quick view", "দ্রুত দেখুন"], compare: ["Compare", "তুলনা"], viewDetails: ["View details", "বিস্তারিত দেখুন"], viewAll: ["View all", "সব দেখুন"], styles: ["styles", "স্টাইল"],
  inThisLook: ["In this look", "এই লুকে"], pieces: ["pieces", "পিস"], completeLook: ["Complete the look", "পুরো লুক"], addLook: ["Add full look to bag", "পুরো লুক ব্যাগে নিন"],
  yourBag: ["Your bag", "আপনার ব্যাগ"], emptyBag: ["Your bag is empty.", "আপনার ব্যাগ খালি।"], continueShopping: ["Continue shopping", "কেনাকাটা চালিয়ে যান"], viewBag: ["View bag", "ব্যাগ দেখুন"], checkout: ["Checkout", "চেকআউট"], remove: ["Remove", "সরান"],
  subtotal: ["Subtotal", "উপমোট"], discount: ["Discount", "ছাড়"], delivery: ["Delivery", "ডেলিভারি"], tax: ["Tax", "কর"], total: ["Total", "মোট"], coupon: ["Coupon code", "কুপন কোড"], apply: ["Apply", "প্রয়োগ"],
  name: ["Full name", "পুরো নাম"], mobile: ["Mobile number", "মোবাইল নম্বর"], email: ["Email", "ইমেইল"], district: ["District", "জেলা"], city: ["City / Thana", "শহর / থানা"], address: ["Address", "ঠিকানা"], notes: ["Order notes (optional)", "অর্ডার নোট (ঐচ্ছিক)"],
  payment: ["Payment", "পেমেন্ট"], placeOrder: ["Place order", "অর্ডার করুন"], delivering: ["Delivery details", "ডেলিভারির তথ্য"], trackOrder: ["Track order", "অর্ডার ট্র্যাক"], orderNumber: ["Order number", "অর্ডার নম্বর"],
  related: ["You may also like", "আরও দেখুন"], recent: ["Recently viewed", "সম্প্রতি দেখা"], reviews: ["Reviews", "রিভিউ"], inStock: ["In stock", "স্টকে আছে"], lowStock: ["Only {n} left", "মাত্র {n}টি বাকি"],
  filters: ["Filters", "ফিল্টার"], sort: ["Sort", "সাজান"], noResults: ["Nothing matches yet.", "কিছু পাওয়া যায়নি।"], signIn: ["Sign in", "সাইন ইন"], signOut: ["Sign out", "সাইন আউট"], register: ["Create account", "অ্যাকাউন্ট খুলুন"],
} as const;
export type Key = keyof typeof dict;
export function translator(locale: Locale, overrides: { key: string; en: string; bn: string }[] = []) {
  return (key: Key, vars?: Record<string, string | number>) => {
    const o = overrides.find((x) => x.key === key);
    let s: string = (o && (locale === "bn" ? o.bn : o.en)) || dict[key][locale === "bn" ? 1 : 0];
    for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}
