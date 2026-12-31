import type * as D from "./defaults.mjs";

export type Brand = typeof D.brand;
export type Theme = typeof D.theme;
export type Animation = typeof D.animation;
export type HeaderSettings = typeof D.header;
export type FooterSettings = typeof D.footer;
export type StoreSettings = typeof D.store;
export type PaymentSettings = typeof D.payments;
export type I18nSettings = { languageToggle: boolean; overrides: { key: string; en: string; bn: string }[] };
export type Settings = {
  brand: Brand; theme: Theme; animation: Animation; header: HeaderSettings; footer: FooterSettings; store: StoreSettings;
  payments: PaymentSettings; notifications: typeof D.notifications; i18n: I18nSettings; maintenance: typeof D.maintenance;
};

export type Props = Record<string, any>;
export type Section = {
  id: string; type: string; hidden?: boolean; props: Props;
  style?: { background?: string; textColor?: string; paddingTop?: number | ""; paddingBottom?: number | ""; fullBleed?: boolean; hideOnMobile?: boolean; hideOnDesktop?: boolean };
  animation?: { reveal?: string; duration?: number | ""; delay?: number | "" };
};
export type PageDoc = { title: string; seoTitle?: string; seoDescription?: string; sections: Section[] };

export type Variant = { id: string; size: string; color: string; hex: string; stock: number; price: number; sku: string };
export type Product = {
  id: string; slug: string; name: string; nameBn: string; material: string; description: string; descriptionBn: string;
  price: number; finalPrice: number; images: { url: string; alt?: string; color?: string }[];
  category: string; categoryName: string; collections: string[]; tags: string[]; featured: boolean; sold: number; createdAt: string;
  sku: string; seoTitle: string; seoDescription: string; variants: Variant[];
};
export type Category = { id: string; slug: string; name: string; name_bn: string; description: string; image: string; seo_title: string; seo_description: string; count: number };
export type Collection = Category & { season: string };
export type Look = { id: string; name: string; image: string; hotspots: { id: string; x: number; y: number; product: string }[] };
export type Catalog = { products: Product[]; categories: Category[]; collections: Collection[]; looks: Look[] };
