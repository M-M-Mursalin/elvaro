import { z } from "zod";
import { DISTRICTS, normalizeMobile } from "../bd";

export const items = z.array(z.object({ variant_id: z.uuid(), qty: z.number().int().min(1).max(20) })).min(1).max(50);
export const mobile = z.string().transform((s, ctx) => normalizeMobile(s) ?? (ctx.addIssue({ code: "custom", message: "Enter a valid Bangladesh mobile number (01XXXXXXXXX)" }), z.NEVER));
export const quote = z.object({ items, coupon: z.string().max(40).optional(), district: z.string().max(60).optional(), phone: z.string().max(20).optional() });
export const checkout = z.object({
  items, coupon: z.string().max(40).optional(),
  name: z.string().trim().min(2, "Enter your name").max(100), phone: mobile, email: z.email("Enter a valid email").max(200),
  district: z.enum(DISTRICTS as [string, ...string[]], { message: "Choose a district" }), city: z.string().trim().min(2, "Enter your city or thana").max(100),
  address: z.string().trim().min(8, "Enter your full address").max(400), notes: z.string().max(500).optional(),
  payment_method: z.enum(["cod", "bkash", "nagad", "sslcommerz"]),
});
export const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Please check the form";
