# Order lifecycle groundwork

`apps/web/src/lib/order-lifecycle.ts` contains the shared business rules for prepaid and COD orders. It is a pure module and does not call Razorpay or Shiprocket, persist orders, or update the live website.

## Behavior

- Prepaid orders become eligible for fulfillment after payment succeeds.
- COD orders become eligible after confirmation. Collection is tracked separately.
- Shipment milestones advance from creation through delivery. Cancellation and return are terminal. A delivered shipment can subsequently be returned.
- Refund updates use the cumulative refunded amount in paise. Repeated totals do not add to the amount again.
- Website status is derived from the payment and shipment state.

These are initial business rules. Confirm COD acceptance, cancellation and return policies with the operations team before using them for live orders.

The cart offers guests a COD form. The server validates the Indian contact and delivery fields, recalculates catalog prices and stock, stores the order and items in one transaction, and creates a fulfillment job in that same transaction. Shiprocket receives the order with `payment_method: COD`. Courier collection/remittance is not marked paid automatically from a delivery event.

## Remaining integration work

The Razorpay payment webhook is available at `POST /api/hooks/payment-events`. Configure `RAZORPAY_WEBHOOK_SECRET` on the server with the webhook secret from Razorpay; it is separate from the API key secret. Subscribe to `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed`. The handler checks Razorpay's `x-razorpay-signature` against the unmodified request body and acknowledges unsupported event types without changing orders.

Checkout returns a private tracking link backed by an HMAC token. Set a long random `ORDER_TRACKING_SECRET` on the server. The customer can use the link at `/track-order`; the API exposes only order items and lifecycle/tracking fields, not the delivery address or contact details. Rotating this secret invalidates previously issued tracking links.

The handler requires order saving to be enabled (`ORDER_DATABASE_ENABLED=true`) or the explicit local MySQL test mode. It updates existing order rows and returns a retryable server error if the database is unavailable. Refund amounts are reconciled from Razorpay's payment record as a cumulative refunded total.

Paid prepaid orders with complete delivery details and confirmed COD orders are placed in a durable `fulfillment_jobs` queue. The browser callback and Razorpay webhook both enqueue prepaid fulfillment idempotently and make an immediate attempt. Failed jobs retry with exponential backoff, up to ten attempts, through `POST /api/jobs/shiprocket-retry`. Configure `SHIPROCKET_RETRY_SECRET` and schedule that endpoint from Hostinger Cron Jobs every five minutes. Shiprocket order creation uses the stable website order number and searches Shiprocket before retrying a potentially completed request, preventing duplicate external orders after lost responses.

Before deployment, install `apps/web/database/002_shiprocket_fulfillment_queue.sql` on an existing four-table database, or use the updated `001_orders.sql` for a fresh database. The migration adds a unique shipment per order and the fulfillment queue. The retry endpoint remains disabled until the order database, Shiprocket credentials, and worker secret are configured.

Run the lifecycle tests from the repository root with `node --test apps/web/tests/order-lifecycle.test.mjs`.
