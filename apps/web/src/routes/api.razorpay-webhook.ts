import { createHmac, timingSafeEqual } from 'node:crypto';
import Razorpay from 'razorpay';
import { apiError, json, withApi } from '@/lib/api.server';
import { localMysqlTestConfigured, localMysqlTestRequested, orderDatabaseEnabled } from '@/lib/database.server';
import { completeCodAdvancePayment, markCodAdvancePaymentFailed, recordCapturedPayment, recordFailedPayment, recordRefundTotal } from '@/lib/order-repository.server';
import { getOrderDelivery } from '@/lib/order-delivery';
import { isLocalDevelopmentUrl } from '@/data/site-pricing';
import { enqueueAndProcessShipment, shiprocketConfigured } from '@/lib/shiprocket.server';

const MAX_WEBHOOK_BYTES = 256 * 1024;

type PaymentEntity = {
	id?: unknown;
	order_id?: unknown;
	amount?: unknown;
	amount_refunded?: unknown;
	currency?: unknown;
	status?: unknown;
};

type RazorpayEvent = {
	event?: unknown;
	payload?: {
		payment?: { entity?: PaymentEntity };
		refund?: { entity?: { payment_id?: unknown; status?: unknown } };
		order?: { entity?: unknown };
	};
};

const readRawBody = async (request: Request): Promise<Buffer> => {
	if (!request.body) return Buffer.alloc(0);
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (!value) continue;
			bytes += value.byteLength;
			if (bytes > MAX_WEBHOOK_BYTES) {
				await reader.cancel();
				throw apiError(413, 'Webhook payload too large');
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	return Buffer.concat(chunks);
};

const validSignature = (rawBody: Buffer, signature: string, secret: string): boolean => {
	if (!/^[a-f\d]{64}$/i.test(signature)) return false;
	const expected = createHmac('sha256', secret).update(rawBody).digest();
	const received = Buffer.from(signature, 'hex');
	return received.length === expected.length && timingSafeEqual(received, expected);
};

const entityId = (value: unknown, prefix: 'order' | 'pay'): string | null =>
	typeof value === 'string' && new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(value) ? value : null;

const asPaise = (value: unknown): number | null =>
	Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : null;

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
	if (!secret) return apiError(503, 'Payment webhook is not configured.');
	const rawBody = await readRawBody(request);
	if (!validSignature(rawBody, request.headers.get('x-razorpay-signature') ?? '', secret)) {
		return apiError(401, 'Webhook authentication failed');
	}

	let event: RazorpayEvent;
	try {
		event = JSON.parse(rawBody.toString('utf8')) as RazorpayEvent;
	} catch {
		return apiError(400, 'Invalid webhook payload');
	}
	const eventName = typeof event.event === 'string' ? event.event : '';
	if (!['payment.captured', 'order.paid', 'payment.failed', 'refund.processed'].includes(eventName)) {
		return json({ received: true, ignored: true });
	}

	const localRequest = isLocalDevelopmentUrl(request.url);
	const localDatabaseEnabled = localRequest && localMysqlTestRequested() && localMysqlTestConfigured();
	if (!orderDatabaseEnabled() && !localDatabaseEnabled) return apiError(503, 'Order database is not enabled.');

	const razorpayKeyId = process.env.RAZORPAY_KEY_ID;
	const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;
	if (!razorpayKeyId || !razorpayKeySecret) return apiError(503, 'Payment API is not configured.');
	const razorpay = new Razorpay({ key_id: razorpayKeyId, key_secret: razorpayKeySecret });

	if (eventName === 'refund.processed') {
		const refund = event.payload?.refund?.entity;
		const paymentId = entityId(refund?.payment_id, 'pay');
		if (!paymentId || refund?.status !== 'processed') return apiError(400, 'Refund event is incomplete');
		const payment = await razorpay.payments.fetch(paymentId);
		const orderId = entityId(payment.order_id, 'order');
		const refundedPaise = asPaise(payment.amount_refunded);
		if (!orderId || refundedPaise === null || payment.currency !== 'INR') return apiError(400, 'Refund event is invalid');
		await recordRefundTotal({ razorpayOrderId: orderId, refundedPaise });
		return json({ received: true });
	}

	const payment = event.payload?.payment?.entity;
	const orderId = entityId(payment?.order_id, 'order');
	const paymentId = entityId(payment?.id, 'pay');
	const amountPaise = asPaise(payment?.amount);
	if (!orderId || !paymentId || amountPaise === null || payment?.currency !== 'INR') {
		return apiError(400, 'Payment event is incomplete');
	}

	if (eventName === 'payment.failed') {
		const codIntentFailed = await markCodAdvancePaymentFailed({ razorpayOrderId: orderId, depositPaise: amountPaise });
		if (!codIntentFailed) await recordFailedPayment({ razorpayOrderId: orderId, razorpayPaymentId: paymentId, totalPaise: amountPaise });
	} else {
		if (payment?.status !== 'captured') return apiError(400, 'Payment is not captured');
		const order = event.payload?.order?.entity;
		const codOrderNumber = await completeCodAdvancePayment({ razorpayOrderId: orderId,
			razorpayPaymentId: paymentId, depositPaise: amountPaise });
		if (codOrderNumber && shiprocketConfigured()) await enqueueAndProcessShipment(codOrderNumber);
		if (!codOrderNumber) {
			await recordCapturedPayment({ razorpayOrderId: orderId, razorpayPaymentId: paymentId,
				totalPaise: amountPaise, delivery: getOrderDelivery(order) });
			if (shiprocketConfigured()) await enqueueAndProcessShipment(orderId);
		}
	}
	return json({ received: true });
});
