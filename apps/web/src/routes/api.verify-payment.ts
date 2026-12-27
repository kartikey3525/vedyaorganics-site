import { createHmac, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';
import { localMysqlTestConfigured, localMysqlTestRequested, orderDatabaseEnabled } from '@/lib/database.server';
import { isLocalDevelopmentUrl } from '@/data/site-pricing';
import { completeCodAdvancePayment, recordCapturedPayment } from '@/lib/order-repository.server';
import { getOrderDelivery } from '@/lib/order-delivery';
import { enqueueAndProcessShipment, shiprocketConfigured } from '@/lib/shiprocket.server';
import { createOrderTrackingToken, getOrderNumberForRazorpayOrder } from '@/lib/order-tracking.server';

type VerifyPaymentInput = {
	razorpay_order_id?: unknown;
	razorpay_payment_id?: unknown;
	razorpay_signature?: unknown;
};

const razorpayCredentials = () => {
	const keyId = process.env.RAZORPAY_KEY_ID;
	const keySecret = process.env.RAZORPAY_KEY_SECRET;

	if (!keyId || !keySecret) return null;

	return { keySecret, client: new Razorpay({ key_id: keyId, key_secret: keySecret }) };
};

const statusCodeOf = (error: unknown): number | undefined => {
	if (!error || typeof error !== 'object' || !('statusCode' in error)) return undefined;

	const status = Number(error.statusCode);
	return Number.isInteger(status) ? status : undefined;
};

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');

	const credentials = razorpayCredentials();
	if (!credentials) return apiError(503, 'Online payments are not configured yet.');

	const input = await readJsonBody<VerifyPaymentInput>(request);
	const orderId = typeof input.razorpay_order_id === 'string' ? input.razorpay_order_id : '';
	const paymentId = typeof input.razorpay_payment_id === 'string' ? input.razorpay_payment_id : '';
	const signature = typeof input.razorpay_signature === 'string' ? input.razorpay_signature : '';

	if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^[a-f\d]{64}$/i.test(signature)) {
		return apiError(400, 'Payment verification details are incomplete or invalid.');
	}

	const expected = createHmac('sha256', credentials.keySecret).update(`${orderId}|${paymentId}`).digest();
	const received = Buffer.from(signature, 'hex');
	if (received.length !== expected.length || !timingSafeEqual(expected, received)) {
		return apiError(400, 'Payment signature could not be verified.');
	}

	try {
		const [order, payment] = await Promise.all([
			credentials.client.orders.fetch(orderId),
			credentials.client.payments.fetch(paymentId),
		]);

		if (payment.order_id !== order.id || payment.amount !== order.amount || payment.currency !== 'INR') {
			return apiError(400, 'Payment details do not match this order.');
		}
		if (!order.receipt?.startsWith('vedya_') || order.notes?.store !== 'Vedya Organics') {
			return apiError(400, 'This payment does not belong to a Vedya order.');
		}

		if (payment.status !== 'captured' || Number(order.amount_paid) < Number(order.amount)) {
			return apiError(409, 'The payment has not been captured yet. Please contact Vedya before retrying.');
		}

		let orderRecordPending = false;
		let orderNumber: string | null = null;
		const localRequest = isLocalDevelopmentUrl(request.url);
		if (orderDatabaseEnabled() || (localRequest && localMysqlTestRequested())) {
			try {
				if (localRequest && !localMysqlTestConfigured()) throw new Error('Local MySQL test is not configured');
				orderNumber = await completeCodAdvancePayment({ razorpayOrderId: order.id,
					razorpayPaymentId: payment.id, depositPaise: Number(payment.amount) });
				if (orderNumber && shiprocketConfigured()) {
					try { await enqueueAndProcessShipment(orderNumber); }
					catch { console.error('COD order needs Shiprocket fulfillment review', { orderNumber }); }
				}
				if (!orderNumber) {
					await recordCapturedPayment({ razorpayOrderId: order.id, razorpayPaymentId: payment.id,
						totalPaise: Number(payment.amount), delivery: getOrderDelivery(order) });
					orderNumber = await getOrderNumberForRazorpayOrder(order.id);
					if (shiprocketConfigured()) {
						try { await enqueueAndProcessShipment(order.id); }
						catch { console.error('Paid order needs Shiprocket fulfillment retry', { orderId: order.id }); }
					}
				}
			} catch {
				// Payment has already succeeded. Do not tell the customer to pay again.
				orderRecordPending = true;
				console.error('Captured payment needs order database reconciliation', { orderId: order.id, paymentId: payment.id });
			}
		} else orderRecordPending = true;
		const trackingToken = !orderRecordPending && orderNumber ? createOrderTrackingToken(orderNumber) : null;
		return json({ verified: true, order_id: order.id, payment_id: payment.id, amount: payment.amount, currency: payment.currency,
			...(orderNumber && trackingToken && { order_number: orderNumber, tracking_token: trackingToken }),
			...(orderRecordPending && { order_record_pending: true }) });
	} catch (error) {
		if (statusCodeOf(error) === 401) return apiError(401, 'Razorpay rejected the server credentials. Check the configured API keys.');

		return apiError(500, 'We could not verify this payment. Please contact Vedya before retrying.');
	}
});
