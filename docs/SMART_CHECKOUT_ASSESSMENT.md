# Vedya Organics smart checkout assessment

Prepared 15 December 2026 from the current workspace. This is an implementation assessment, not a production deployment record.

## Current architecture

- React Router 8 application with a Node.js/Express server in `apps/web/server.ts`.
- Hostinger Ecommerce supplies the product catalog and inventory through `apps/web/src/api/ecommerce-api.ts`.
- The cart is browser-local (`e-commerce-cart`) in `apps/web/src/hooks/use-ecommerce-cart.tsx`.
- `/api/create-order` recalculates the INR total from current catalog prices and creates a Razorpay order. Customer name, email, phone and delivery fields are attached to Razorpay order notes.
- `/api/verify-payment` verifies the Razorpay signature, then fetches the order/payment and confirms capture. It returns a verified result, but does not persist an order or payment record in this application.
- No Firebase, database client, customer/address persistence, OTP flow, Google Places integration, webhook route, or staging environment is configured in the source or app environment keys.
- Existing admin visibility is provided by Hostinger Ecommerce. This custom Razorpay path does not itself write an order into a local order table.

## Work prepared in this workspace

- Created a pre-change source archive at `backups/vedya-pre-smart-checkout-2026-12-15.zip`. It excludes `.env` secrets, generated build output, dependency folders, caches, and the prior source archive.
- Added a server-side six-digit India PIN lookup route at `POST /api/pincode`. It validates the input, looks up matching post offices, normalizes fields, and returns clear not-found/provider errors.
- Updated the guest checkout form for a 10-digit Indian mobile number with `+91` supplied to Razorpay, editable address details, PIN-based district/state suggestions, and a post-office selector when the PIN maps to multiple offices.
- Kept guest checkout available; PIN lookup failure leaves the address fields editable.
- Preserved the existing Razorpay order creation and signature verification flow.

## API reference

### Existing and prepared routes

| Route | Method | Purpose | Current behavior |
| --- | --- | --- | --- |
| `/api/create-order` | POST | Create Razorpay order | Accepts `{ items: [{ productId, variantId, quantity }], customer: { name, email, phone, address1, address2, postOffice, city, state, postalCode } }`. Re-reads product and stock data server-side; customer/address values are placed in Razorpay notes. Returns order ID, amount, currency, checkout key ID, and prefill. |
| `/api/verify-payment` | POST | Verify payment | Accepts Razorpay order/payment/signature values. Verifies the HMAC and fetches Razorpay order/payment to confirm amount, currency, capture state and Vedya receipt marker. Does not persist a local order. |
| `/api/pincode` | POST | Lookup India PIN code | Accepts `{ pincode: "6 digits" }`. Returns `{ offices: [{ name, district, state, block, pincode }] }`; invalid/missing results return a JSON error. |

### Proposed authenticated routes (not implemented yet)

- `POST /api/customer/profile` — verify Firebase ID token, then retrieve or create the profile for its verified phone.
- `POST /api/customer/addresses` — create/update a saved address for the authenticated customer.
- `GET /api/customer/addresses` — list the authenticated customer's saved addresses; never query by unverified phone.
- `DELETE /api/customer/addresses/:id` — delete only an address owned by the authenticated customer.
- `POST /api/webhooks/razorpay` — verify the raw request body with the configured webhook secret and apply idempotent payment/order transitions.

## Recommended target architecture

Keep the current Node/React Router app and same-origin `/api/*` routes initially. This avoids introducing a second deployment and keeps checkout on one origin. Add narrowly scoped modules:

1. Firebase Phone Auth on the client for SMS OTP and reCAPTCHA protection; the Node server verifies Firebase ID tokens with Firebase Admin before reading or changing a customer profile.
2. A configured MySQL/PostgreSQL database (or an explicitly selected managed Firebase database) for customer profiles, saved addresses, orders, payment records, and webhook idempotency. Use migrations and least-privilege credentials; do not store OTP codes.
3. Google Places browser autocomplete using a website-restricted key, India restriction, session tokens, and only required fields. Keep house/flat and landmark editable.
4. Existing server-side product-price calculation and Razorpay order creation, extended to create a pending internal order before opening checkout.
5. Existing payment callback verification plus a Razorpay webhook endpoint that verifies the raw-body webhook signature. Both paths must apply idempotent status transitions using the database.
6. Admin visibility through a supported Hostinger order integration or a documented internal order view. No undocumented Hostinger endpoint should be assumed.

Do not add customer/address tables until the storage provider and access model are selected. If relational storage is chosen, model customers keyed by normalized verified phone, addresses keyed to customers, orders with immutable item/amount/address snapshots, and payments with unique Razorpay order/payment IDs. Use foreign keys, indexes, and unique constraints for idempotency.

## Delivery plan

1. Confirm staging hostname and deploy a copy of the Node app there; keep production untouched.
2. Select and provision customer storage; provide a least-privilege connection secret for staging.
3. Configure Firebase Phone Auth and authorized staging domain; add Firebase Admin server credentials through Hostinger environment settings.
4. Configure a Google Places key restricted to the staging hostname and required Places API only.
5. Add migrations, authenticated customer/address APIs, OTP verification middleware, and PIN-code lookup tests.
6. Extend checkout to retrieve or register a profile only after verified OTP; preserve guest checkout.
7. Add pending-order persistence, webhook signature verification, idempotent status updates, and reconciliation handling.
8. Run unit/API tests and staging purchase scenarios with Razorpay test credentials, including duplicate callbacks, failed payment, lookup failure, and mobile layout.
9. Review privacy notice/consent and retention policy for phone/address data.
10. Deploy to production only after staging acceptance and an agreed rollback plan.

## Required setup before the remaining implementation

- Staging domain/URL and confirmation that its Hostinger Node app can run the current project.
- Chosen database provider, staging database, and a secret connection string supplied through Hostinger environment settings.
- Firebase project with Phone Authentication enabled, staging domain authorized, and Firebase Admin service credentials stored server-side.
- Google Maps Platform project with Places API enabled and a restricted browser key for the staging domain.
- Razorpay test-mode webhook secret and the intended webhook URL/event configuration. Keep all secrets in Hostinger environment settings; never paste them into source or chat.
- Confirmation of how paid orders should appear in the existing Hostinger Ecommerce admin, since the current Razorpay routes do not persist orders there.

## Verification status

- `npm.cmd run typecheck` passed after the PIN lookup and checkout form changes.
- `npm.cmd run build` passed for this change set.
- Full OTP, saved-address, Google Places, webhook, and payment lifecycle tests cannot pass until their staging services and credentials are configured.
- No production files or live settings were changed from this workspace.
