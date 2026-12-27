import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';
import { getCustomerOrderTracking, verifyOrderTrackingToken } from '@/lib/order-tracking.server';

type TrackingRequest = { order_number?: unknown; token?: unknown };

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	if (!process.env.ORDER_TRACKING_SECRET) return apiError(503, 'Order tracking is temporarily unavailable.');
	const input = await readJsonBody<TrackingRequest>(request);
	const orderNumber = typeof input.order_number === 'string' ? input.order_number.trim().toUpperCase() : '';
	const token = typeof input.token === 'string' ? input.token.trim() : '';
	if (!/^VEDYA-[A-F0-9]{32}$/.test(orderNumber) || !verifyOrderTrackingToken(orderNumber, token)) {
		return apiError(404, 'We could not find that order. Check your tracking link and try again.');
	}
	const order = await getCustomerOrderTracking(orderNumber);
	return order ? json({ order }) : apiError(404, 'We could not find that order. Check your tracking link and try again.');
});
