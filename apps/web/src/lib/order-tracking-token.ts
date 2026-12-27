import { createHmac, timingSafeEqual } from 'node:crypto';

export function createOrderTrackingToken(orderNumber: string, secret: string | undefined = process.env.ORDER_TRACKING_SECRET): string | null {
	if (!secret) return null;
	return createHmac('sha256', secret).update(orderNumber).digest('hex');
}

export function verifyOrderTrackingToken(orderNumber: string, token: string, secret: string | undefined = process.env.ORDER_TRACKING_SECRET): boolean {
	const expected = createOrderTrackingToken(orderNumber, secret);
	if (!expected || !/^[a-f\d]{64}$/i.test(token)) return false;
	const a = Buffer.from(expected, 'hex');
	const b = Buffer.from(token, 'hex');
	return a.length === b.length && timingSafeEqual(a, b);
}
