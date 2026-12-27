# Live order system setup

This guide configures the existing Hostinger production site. It does not require a second website or database. Do not enable checkout until the database and required server settings are ready, because checkout now refuses to start a payment when it cannot securely save the order.

## Database

The existing Hostinger database must contain `orders`, `order_items`, `order_status_history`, `shipments`, and `fulfillment_jobs`. The existing database has the first four tables, and `002_shiprocket_fulfillment_queue.sql` was imported successfully to add the fulfillment queue and one-shipment-per-order constraint. Do not import it again.

In Hostinger, confirm the backend variables match the database connection card: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`. For this same-host deployment the configured host is `127.0.0.1`, port `3306`. Keep all values server-side. Run `npm.cmd run db:check --workspace apps/web` from a machine that can reach the configured database, or use Hostinger runtime logs to verify the app's DB connection. The command does not write an order.

## Required Hostinger environment variables

Set these in the website's backend Environment variables page. Never put secret values in Git, a webhook URL, or frontend variables.

| Key | Production value |
| --- | --- |
| `ORDER_DATABASE_ENABLED` | `true` after schema and DB login are confirmed |
| `ORDER_DATABASE_CHECK_ON_START` | `false` after the DB health check |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Values from the Hostinger database connection card |
| `ORDER_TRACKING_SECRET` | New long random secret, generated and stored in Hostinger |
| `RAZORPAY_WEBHOOK_SECRET` | Same secret configured on the Razorpay webhook, not the Razorpay API key secret |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | Shiprocket API login credentials |
| `SHIPROCKET_PICKUP_LOCATION` | Exact pickup-location name already configured in Shiprocket |
| `SHIPROCKET_WEBHOOK_KEY` | Secret token configured on the Shiprocket webhook |
| `SHIPROCKET_RETRY_SECRET` | New long random secret, generated and stored in Hostinger |
| `SHIPROCKET_PACKAGE_LENGTH_CM`, `SHIPROCKET_PACKAGE_BREADTH_CM`, `SHIPROCKET_PACKAGE_HEIGHT_CM`, `SHIPROCKET_PACKAGE_WEIGHT_KG` | Actual packed parcel dimensions and weight; replace the example defaults before fulfillment |

Do not enable the live database flag until the current Hostinger deployment includes this code and all required values above are present. `ORDER_TRACKING_SECRET` and the database flag are mandatory for starting checkout. If a secret is missing, the payment/order endpoints return a configuration error rather than accepting a payment without an order record.

## Provider webhooks and retries

- Razorpay: `POST https://vedyaorganics.com/api/hooks/payment-events`. Configure `payment.captured`, `order.paid`, `payment.failed`, and `refund.processed`. Copy the Razorpay webhook secret into `RAZORPAY_WEBHOOK_SECRET` in Hostinger.
- Shiprocket: `POST https://vedyaorganics.com/api/hooks/parcel-events`. Configure the same token as `SHIPROCKET_WEBHOOK_KEY` in Hostinger and in Shiprocket's webhook settings.
- Hostinger Cron Jobs: every five minutes, send `POST https://vedyaorganics.com/api/jobs/shiprocket-retry` with `Authorization: Bearer <SHIPROCKET_RETRY_SECRET>`. Keep the bearer value in the cron configuration; never append it to the URL.

## Enable live checkout

1. Deploy the current production ZIP from this repository to the existing Hostinger website, replacing the older deployed archive.
2. Add or update the environment keys above in Hostinger. Enter secret values directly in Hostinger; this repository intentionally contains none.
3. Restart/rebuild the app so the new environment values are loaded.
4. Confirm Hostinger shows the new deployment as **Completed** and **Current**, and `/api/health` and the runtime logs show no database startup errors.
5. Confirm the three provider endpoints are saved in Razorpay, Shiprocket, and Hostinger Cron Jobs. Webhook endpoints should return success only for correctly signed/token-authenticated requests.
6. Set `ORDER_DATABASE_ENABLED=true` and restart once more. Checkout should be available only after this explicit production activation.
7. Make an ordinary-price prepaid order when ready. Confirm one order and item rows exist, payment becomes captured, one fulfillment job is created, and a single shipment row receives Shiprocket IDs/AWB. Do not use discounted prices or test credentials on production.

## Operation notes

Prepaid orders are saved before payment starts, then marked paid only after Razorpay verification/webhook. COD orders are saved with the delivery address and queued as COD after confirmation; courier cash collection/remittance still needs reconciliation by the business. Shiprocket fulfillment retries temporary failures with backoff. Review `fulfillment_jobs` and Hostinger runtime logs if a shipment does not advance. A unique DB key and Shiprocket reference lookup protect against duplicate shipments.

Magic Checkout must provide a complete delivery address for automatic shipment creation. Confirm package values against the actual packed product; the sample defaults are not a shipping specification. Retain customer order data only as long as the business needs it and follows its privacy policy.
