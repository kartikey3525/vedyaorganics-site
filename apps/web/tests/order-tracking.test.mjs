import assert from 'node:assert/strict';
import test from 'node:test';
import { createOrderTrackingToken, verifyOrderTrackingToken } from '../src/lib/order-tracking-token.ts';

test('order tracking token is bound to one order number', () => {
	const secret = 'test-only-order-tracking-secret';
	const orderNumber = 'VEDYA-0123456789ABCDEF0123456789ABCDEF';
	const token = createOrderTrackingToken(orderNumber, secret);
	assert.ok(token);
	assert.equal(verifyOrderTrackingToken(orderNumber, token, secret), true);
	assert.equal(verifyOrderTrackingToken('VEDYA-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF', token, secret), false);
	assert.equal(verifyOrderTrackingToken(orderNumber, 'not-a-token', secret), false);
});

test('tracking token generation is disabled without the server secret', () => {
	assert.equal(createOrderTrackingToken('VEDYA-0123456789ABCDEF0123456789ABCDEF', undefined), null);
});
