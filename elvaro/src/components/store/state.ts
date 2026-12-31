"use client";
import { persisted } from "@/lib/persist";
export type CartLine = { variantId: string; slug: string; name: string; image: string; size: string; color: string; price: number; qty: number; max: number };
export const cartStore = persisted<CartLine>("elvaro.cart");
export const wishStore = persisted<string>("elvaro.wish");
export const compareStore = persisted<string>("elvaro.compare");
export const recentStore = persisted<string>("elvaro.recent");
