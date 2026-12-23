# Order database setup

## First-time setup

1. In Hostinger, open the new database in phpMyAdmin and select it.
2. Choose Import and import `apps/web/database/001_orders.sql` once. Check that `orders`, `order_items`, `shipments` and `order_status_history` appear. If you already imported a previous schema, stop and compare the tables before importing.
3. In the site's backend environment settings, enter `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` using the values from the database connection card. Use the full prefixed names shown by Hostinger.
4. Leave `ORDER_DATABASE_ENABLED=false` until the schema is imported and you are ready to test. For a test deployment, set it to `true` and restart the app. Use a separate test database for local development.
5. Place a Razorpay test-mode order. In phpMyAdmin check the new `orders` row and its `order_items` rows. Once the browser completes payment verification, the order should show `paid` and `confirmed`.

Before enabling order saving, run `npm.cmd run db:check --workspace apps/web` from the project root in an environment that can reach the database. This checks the connection and four tables without writing an order. Hostinger may only make the database reachable from its hosting environment.

On Hostinger, set `ORDER_DATABASE_CHECK_ON_START=true` with order saving still disabled, then restart the updated app. Look for `VEDYA order database connected. All four tables are available.` in the runtime logs. Turn the check off after confirming it succeeds. It does not change the site’s order data.

## Current scope

The application saves prepaid order and item snapshots when creating a Razorpay order and records a captured payment when the existing browser verification flow completes. If the fetched order includes a complete Indian Magic Checkout shipping address, it is saved too. Standard Checkout may omit it. Confirm your account returns `customer_details.shipping_address` before relying on this for fulfillment. Shipment tables are ready for later integration but are not populated yet.

If the browser closes after payment, or the database update fails after capture, the order can remain pending. Review the Razorpay payment in the dashboard and reconcile the order before fulfillment. The server logs the provider IDs for a failed database update without customer details. Automated reconciliation, COD ordering, shipment creation and tracking updates remain to be built.

Keep a database backup and agree on a retention period for customer delivery information when that data is added. Do not enable the feature on production before testing with the intended database.
