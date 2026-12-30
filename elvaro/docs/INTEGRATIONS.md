# Integrations that still need your credentials

| Integration | State | You need |
|---|---|---|
| Supabase | Built. Tested against a local equivalent, not a hosted project | Project URL, anon key, service-role key |
| Cash on delivery | Working, tested | Nothing |
| SSLCommerz | Built. Tested only against a mock gateway | Sandbox, then live, store ID and password |
| bKash Tokenized Checkout | Built. Tested only against a mock gateway. No refund or status-query calls | App key, app secret, username, password, live base URL |
| Nagad | **Not implemented.** A configuration slot only | Merchant kit; then add `start` and `verify` in `src/lib/server/payments.ts` |
| Order email (Resend) | Built, never sent for real | API key and a verified sender domain |
| Account email (Supabase Auth) | Flow tested locally | Your own SMTP and the two email templates |
| Vercel | Configuration included, not deployed | Account |

## Before taking online payments

1. Set sandbox credentials, enable the method, and pay a test order end to end.
2. Cancel a payment and fail one; check the order is cancelled and stock returns.
3. Compare the amount in the gateway portal with the order total.
4. Ask SSLCommerz to set your IPN URL to the same callback if their panel requires it.
5. Run the cron more often than daily (see DEPLOY-VERCEL.md).

## Not included

No SMS, courier API (tracking details are typed by staff), analytics or advertising pixels, or newsletter sending.
Export subscribers or connect your email tool.
