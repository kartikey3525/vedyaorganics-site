import assert from 'node:assert/strict';
import test from 'node:test';
import { getOrderDelivery } from '../src/lib/order-delivery.ts';

test('maps a complete Magic Checkout shipping address', () => {
	const order = { customer_details: { email: 'test@example.com', contact: '+919876543210',
		shipping_address: { name: 'Test Customer', line1: '12 Main Road', line2: 'Flat 2',
			city: 'Pune', state: 'Maharashtra', zipcode: '411001', country: 'in' } } };
	assert.deepEqual(getOrderDelivery(order), { name: 'Test Customer', email: 'test@example.com',
		phone: '+919876543210', line1: '12 Main Road', line2: 'Flat 2', city: 'Pune', state: 'Maharashtra',
		pincode: '411001', country: 'IN' });
});

test('does not invent a delivery address for standard or incomplete orders', () => {
	assert.equal(getOrderDelivery({ id: 'order_test' }), null);
	assert.equal(getOrderDelivery({ customer_details: { shipping_address: { name: 'Test', line1: '12 Main Road',
		city: 'Pune', state: 'Maharashtra', zipcode: 'bad', country: 'in' } } }), null);
});
