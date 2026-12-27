# Order lifecycle

`apps/web/src/lib/order-lifecycle.ts` contains shared business rules for prepaid and COD orders.

## Customer flow

- Prepaid checkout stores the order and item snapshot before requesting payment. Razorpay verification and signed webhook events update the saved payment status.
- COD checkout collects a fixed ₹100 advance with Razorpay. The server keeps a short-lived checkout intent, but does not create an `orders` row until payment capture is verified. It then writes one `cod_advance` order, marks ₹100 prepaid, and records the remaining balance due on delivery.
- Paid prepaid orders with complete delivery details enter the durable `fulfillment_jobs` queue.
- Shiprocket order creation uses the stable website order number. A unique database shipment row and a Shiprocket reference lookup help prevent duplicate shipments if a request is retried.
- Shiprocket callbacks update shipment status and tracking details. The customer can view item and order/shipping status through the private HMAC-protected `/track-order` link; delivery address and contact details are not returned by that tracking API.
- Temporary fulfillment failures retry with exponential backoff, up to ten attempts, through `POST /api/jobs/shiprocket-retry`.

COD advance orders are deliberately not queued for Shiprocket yet. The public Shiprocket custom-order schema documents COD and `sub_total` but no separate collectable balance, so automatic shipment creation could make the courier collect the full amount after the customer already paid ₹100. Confirm Shiprocket's supported partial-COD representation before enabling this shipment path.

## Server configuration required

This code has been committed to `main`, but it becomes live only after Hostinger deploys the newest source archive and its production configuration is completed. The current Hostinger deployment is still the older manually uploaded ZIP. See `docs/ORDER_DATABASE_SETUP.md` for the production setup sequence.

Import `apps/web/database/003_cod_advance.sql` into the production database before deploying this flow. It is a one-time migration. Set `ORDER_DATABASE_ENABLED=true` only after deployment and database/schema verification. `ORDER_TRACKING_SECRET` is also mandatory for checkout. With either absent, the payment/order API returns a configuration error instead of taking payment without secure order storage.

Configure `RAZORPAY_WEBHOOK_SECRET` to match the Razorpay webhook secret, separate from the Razorpay API key secret. Subscribe to `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed`. The handler validates Razorpay's signature against the original request body.

Configure Shiprocket's API credentials and pickup location server-side. The Shiprocket webhook is `POST /api/hooks/parcel-events`; its token must match `SHIPROCKET_WEBHOOK_KEY`. Configure Hostinger Cron Jobs to POST to `/api/jobs/shiprocket-retry` every five minutes with `Authorization: Bearer <SHIPROCKET_RETRY_SECRET>`. Keep the bearer value out of the URL.

`SHIPROCKET_PACKAGE_LENGTH_CM`, `SHIPROCKET_PACKAGE_BREADTH_CM`, `SHIPROCKET_PACKAGE_HEIGHT_CM`, and `SHIPROCKET_PACKAGE_WEIGHT_KG` must describe the actual packed product. Example defaults are not shipping specifications.

## Verification

From the repository root, run:

```sh
npm.cmd run build --workspace apps/web
npm.cmd run typecheck --workspace apps/web
node --test apps/web/tests/*.test.mjs
```

Before accepting live orders, verify deployment is **Completed** and **Current**, the app connects to the six required tables, provider endpoints and retry cron are configured, and a successful COD advance payment creates exactly one order with ₹100 prepaid and the correct balance due. Prepaid checkout should continue to create one durable order, one fulfillment job, and at most one shipment.
