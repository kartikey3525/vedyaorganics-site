# Vedya Organics smart checkout assessment

Prepared 15 December 2026 from the current workspace. This is an implementation assessment, not a production deployment record.

## Current architecture

- React Router 8 application with a Node.js/Express server in `apps/web/server.ts`.
- Hostinger Ecommerce supplies the product catalog and inventory through `apps/web/src/api/ecommerce-api.ts`.
- The cart is browser-local (`e-commerce-cart`) in `apps/web/src/hooks/use-ecommerce-cart.tsx`.
- `/api/create-order` recalculates the INR total and inventory from the live catalog, creates Magic Checkout line items for Razorpay, and sends the customer directly to Razorpay to enter contact and delivery details.
- `/api/verify-payment` verifies the Razorpay signature, then fetches the order/payment and confirms capture. It returns a verified result, but does not persist an order or payment record in this application.
- No Firebase, database client, customer/address persistence, OTP flow, Google Places integration, webhook route, or staging environment is configured in the source or app environment keys.
- Existing admin visibility is provided by Hostinger Ecommerce. This custom Razorpay path does not itself write an order into a local order table.

## Work prepared in this workspace

- Created a pre-change source archive at `backups/vedya-pre-smart-checkout-2026-12-15.zip`. It excludes `.env` secrets, generated build output, dependency folders, caches, and the prior source archive.
- Added a server-side six-digit India PIN lookup route at `POST /api/pincode`. It validates the input, looks up area data, returns only district/state pairs, and provides clear not-found/provider errors.
- Removed the website's contact/address form so the cart's **Pay now** action opens Razorpay checkout directly.
- Added Razorpay Magic Checkout line item metadata (`line_items_total` and `line_items`) so an enabled Magic Checkout account can collect delivery information at the gateway. Prices and stock are still validated server-side before the order is created.
- Preserved server-side payment signature and capture verification.
- The India PIN lookup endpoint remains available, but the cart no longer calls it because address entry now happens in Razorpay.

## Saved customer details status

Phone number alone cannot be used to retrieve a customer's name or address. This project still has no customer account database or OTP provider, so no phone-based profile lookup or OTP action is exposed. Guest checkout remains available; Razorpay Magic Checkout collects the customer contact and delivery details. To enable site-managed saved addresses, provision the services listed below, then implement phone verification and authenticated profile/address storage. Never use Razorpay order notes as a customer directory or return profile data based only on a submitted phone number.

The PIN lookup and device location suggestion routes are not connected to the current cart checkout. The **Use my location** button was paused at the user's request; its parser and server route are retained for possible future use if address entry returns to this site.

To enable it, set `GOOGLE_MAPS_GEOCODING_API_KEY` in the server's environment (see `apps/web/.env.example`), enable Google Maps Geocoding API and billing in the associated project, and restrict the server key to that API. Google requires a key and billing for Geocoding requests. Browser geolocation also requires HTTPS and customer permission.

## API reference

### Existing and prepared routes

| Route | Method | Purpose | Current behavior |
| --- | --- | --- | --- |
| `/api/create-order` | POST | Create Razorpay Magic Checkout order | Accepts `{ items: [{ productId, variantId, quantity }] }`. Re-reads product and stock data server-side; returns an order ID, total, currency, and checkout key ID. Includes the Razorpay Magic Checkout line item fields used by address-enabled checkout. |
| `/api/verify-payment` | POST | Verify payment | Accepts Razorpay order/payment/signature values. Verifies the HMAC and fetches Razorpay order/payment to confirm amount, currency, capture state and Vedya receipt marker. Does not persist a local order. |
| `/api/pincode` | POST | Lookup India PIN code | Accepts `{ pincode: "6 digits" }`. Returns unique `{ areas: [{ district, state }] }` values only; invalid/missing results return a JSON error. |
| `/api/location` | POST | Reverse geocode a customer-approved device location | Empty JSON checks whether the optional provider is configured. `{ latitude, longitude }` returns Indian address suggestions only. Coordinates are validated, rounded for the request, and not stored. Rate limited per visitor. |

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
- For device location suggestions: Google Maps Platform project with Geocoding API and billing enabled, plus a server-side `GOOGLE_MAPS_GEOCODING_API_KEY` restricted to Geocoding API (and to the server egress IP if the host provides a stable one). A separate Places API/browser key is only needed if the proposed address autocomplete feature is later implemented.
- Razorpay test-mode webhook secret and the intended webhook URL/event configuration. Keep all secrets in Hostinger environment settings; never paste them into source or chat.
- Confirm Razorpay Magic Checkout is enabled for the account and test that the live checkout collects a delivery address from a new guest customer. Razorpay documents Magic Checkout as an on-demand feature; a dashboard address option alone may not mean this API order flow is enabled.
- Confirmation of how paid orders should appear in the existing Hostinger Ecommerce admin, since the current Razorpay routes do not persist orders there.

## Verification status

- `npm.cmd run test --prefix apps/web` passed after the direct-to-Razorpay checkout change: 7 helper tests cover the paused PIN and location suggestion code.
- `npm.cmd run typecheck --prefix apps/web` passed after direct-to-Razorpay checkout was implemented.
- `npm.cmd run build --prefix apps/web` passed after direct-to-Razorpay checkout was implemented.
- `npm.cmd run typecheck --prefix apps/web` passed after the checkout autofill changes.
- `npm.cmd run build --prefix apps/web` passed after the checkout autofill changes.
- `npm.cmd run lint --prefix apps/web` could not run because the installed `oxlint` package is missing its Windows native binding.
- OTP, saved-address, account-enumeration, and payment lifecycle tests remain pending because the required identity/storage provider and staging credentials are not configured. No OTP or saved-address flow was added without them.
- No production files or live settings were changed from this workspace.
