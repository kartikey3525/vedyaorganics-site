# Order lifecycle groundwork

`apps/web/src/lib/order-lifecycle.ts` contains the shared business rules for prepaid and COD orders. It is a pure module and does not call Razorpay or Shiprocket, persist orders, or update the live website.

## Behavior

- Prepaid orders become eligible for fulfillment after payment succeeds.
- COD orders become eligible after confirmation. Collection is tracked separately.
- Shipment milestones advance from creation through delivery. Cancellation and return are terminal. A delivered shipment can subsequently be returned.
- Refund updates use the cumulative refunded amount in paise. Repeated totals do not add to the amount again.
- Website status is derived from the payment and shipment state.

These are initial business rules. Confirm COD acceptance, cancellation and return policies with the operations team before using them for live orders.

## Remaining integration work

Production use requires durable order storage, a process to record provider updates and a fulfillment worker. The worker must track the creation result before retrying a shipment request. The eligibility helper alone does not prevent duplicate external orders. Provider event processing and live configuration remain unimplemented.

Run the lifecycle tests from the repository root with `node --test apps/web/tests/order-lifecycle.test.mjs`.
