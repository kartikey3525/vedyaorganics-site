import assert from 'node:assert/strict';
import test from 'node:test';
import { applyOrderEvent, createOrderLifecycle, getWebsiteOrderStatus, isReadyForFulfillment } from '../src/lib/order-lifecycle.ts';

test('prepaid fulfillment requires successful payment and stops once shipment is created', () => {
	let order = createOrderLifecycle('prepaid', 120000);
	assert.equal(isReadyForFulfillment(order), false);
	order = applyOrderEvent(order, { type: 'payment_failed' });
	order = applyOrderEvent(order, { type: 'payment_succeeded' });
	assert.equal(isReadyForFulfillment(order), true);
	order = applyOrderEvent(order, { type: 'shipment_updated', status: 'created' });
	assert.equal(isReadyForFulfillment(order), false);
	assert.equal(getWebsiteOrderStatus(order), 'Preparing shipment');
});

test('COD can be confirmed without prepayment and collected separately', () => {
	let order = createOrderLifecycle('cod', 50000);
	order = applyOrderEvent(order, { type: 'payment_succeeded' });
	assert.equal(order.payment, 'pending');
	order = applyOrderEvent(order, { type: 'cod_confirmed' });
	assert.equal(isReadyForFulfillment(order), true);
	order = applyOrderEvent(order, { type: 'shipment_updated', status: 'delivered' });
	order = applyOrderEvent(order, { type: 'cod_collected' });
	assert.equal(order.payment, 'paid');
	assert.equal(getWebsiteOrderStatus(order), 'Delivered');
});

test('repeated or delayed shipment and payment updates do not regress status', () => {
	let order = createOrderLifecycle('prepaid', 50000);
	order = applyOrderEvent(order, { type: 'payment_succeeded' });
	order = applyOrderEvent(order, { type: 'shipment_updated', status: 'in_transit' });
	assert.equal(applyOrderEvent(order, { type: 'payment_failed' }), order);
	assert.equal(applyOrderEvent(order, { type: 'shipment_updated', status: 'in_transit' }), order);
	assert.equal(applyOrderEvent(order, { type: 'shipment_updated', status: 'created' }), order);
	order = applyOrderEvent(order, { type: 'shipment_updated', status: 'delivered' });
	order = applyOrderEvent(order, { type: 'shipment_updated', status: 'returned' });
	assert.equal(getWebsiteOrderStatus(order), 'Returned');
});

test('refund totals support partial and full refunds without double counting', () => {
	let order = applyOrderEvent(createOrderLifecycle('prepaid', 50000), { type: 'payment_succeeded' });
	order = applyOrderEvent(order, { type: 'refund_total_updated', refundedPaise: 10000 });
	assert.equal(order.payment, 'partially_refunded');
	assert.equal(applyOrderEvent(order, { type: 'refund_total_updated', refundedPaise: 10000 }), order);
	assert.equal(applyOrderEvent(order, { type: 'refund_total_updated', refundedPaise: 60000 }), order);
	order = applyOrderEvent(order, { type: 'refund_total_updated', refundedPaise: 50000 });
	assert.equal(getWebsiteOrderStatus(order), 'Refunded');
});

test('rejects invalid order totals', () => {
	assert.throws(() => createOrderLifecycle('prepaid', 0), RangeError);
	assert.throws(() => createOrderLifecycle('cod', 12.5), RangeError);
});
