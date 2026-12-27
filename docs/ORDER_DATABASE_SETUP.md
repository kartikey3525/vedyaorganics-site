# Order database setup

## First-time setup

1. In Hostinger, open the new database in phpMyAdmin and select it.
2. For a new database, import `apps/web/database/001_orders.sql`. If the original four tables are already installed, run `apps/web/database/002_shiprocket_fulfillment_queue.sql` once instead. It adds the durable Shiprocket retry queue and a unique shipment-per-order index. Check for multiple `shipments` rows with the same `order_id` before running the migration; resolve any duplicates manually first.
3. In the site's backend environment settings, enter `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` using the values from the database connection card. Use the full prefixed names shown by Hostinger.
4. Leave `ORDER_DATABASE_ENABLED=false` until the schema is imported and you are ready to test. For a test deployment, set it to `true` and restart the app. Use a separate test database for local development.
5. Place a Razorpay test-mode order. In phpMyAdmin check the new `orders` row and its `order_items` rows. Once the browser completes payment verification, the order should show `paid` and `confirmed`.

Before enabling order saving, run `npm.cmd run db:check --workspace apps/web` from the project root in an environment that can reach the database. This checks the connection and five tables without writing an order. Hostinger may only make the database reachable from its hosting environment.

On Hostinger, set `ORDER_DATABASE_CHECK_ON_START=true` with order saving still disabled, then restart the updated app. Look for `VEDYA order database connected. All four tables are available.` in the runtime logs. Turn the check off after confirming it succeeds. It does not change the site’s order data.

## Current scope

The application saves prepaid order and item snapshots when creating a Razorpay order and records a captured payment from the verified browser callback or Razorpay webhook. Shiprocket fulfillment is queued only after a paid order has a complete Indian delivery address. The queue prevents concurrent duplicate creation, retries temporary failures, and recovers a Shiprocket order by its stable website order number after an interrupted request.

For live operation, set `ORDER_TRACKING_SECRET` to a long random value and `RAZORPAY_WEBHOOK_SECRET` to the secret configured in the Razorpay webhook. Add a separate long random `SHIPROCKET_RETRY_SECRET` in Hostinger, then create a Hostinger cron job that POSTs to `/api/jobs/shiprocket-retry` every five minutes with `Authorization: Bearer <SHIPROCKET_RETRY_SECRET>`. Keep these values out of Git and URLs. Shiprocket's webhook updates tracking statuses.

If Magic Checkout does not return `customer_details.shipping_address`, the prepaid order is saved but cannot be fulfilled automatically until a complete delivery address is available. COD checkout collects a delivery address directly; it is available only when the database and fulfillment migration are installed and order saving is enabled. COD collection/remittance reconciliation remains an operations step.

Keep a database backup and agree on a retention period for customer delivery information when that data is added. Do not enable the feature on production before testing with the intended database.
