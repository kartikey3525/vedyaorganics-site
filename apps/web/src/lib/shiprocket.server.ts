import { timingSafeEqual } from 'node:crypto';
import {
	claimShiprocketFulfillment, completeShiprocketFulfillment, enqueueShiprocketFulfillment,
	failShiprocketFulfillment, getFulfillmentOrder, getShiprocketShipmentState,
	markShiprocketPickupRequested, saveShiprocketOrderStage, updateShipmentFromWebhook,
} from './order-repository.server';

const base = 'https://apiv2.shiprocket.in/v1/external';
const credentials = () => ({ email: process.env.SHIPROCKET_EMAIL, password: process.env.SHIPROCKET_PASSWORD,
	pickup: process.env.SHIPROCKET_PICKUP_LOCATION, webhookKey: process.env.SHIPROCKET_WEBHOOK_KEY });

class ShiprocketRequestError extends Error {
	constructor(readonly operation: string, readonly status: number) {
		super(`Shiprocket ${operation} failed (${status})`);
	}
}

function operationFor(path: string): string {
	if (path === '/auth/login') return 'login';
	if (path === '/orders/create/adhoc') return 'create_order';
	if (path.startsWith('/orders/show/')) return 'order_details';
	if (path.startsWith('/orders?')) return 'find_order';
	if (path === '/courier/assign/awb') return 'assign_awb';
	if (path === '/courier/generate/pickup') return 'request_pickup';
	return 'request';
}

async function api<T>(path: string, token: string, body?: unknown, method = 'POST'): Promise<T> {
	const response = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${token}`,
		'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
		.catch(() => { throw new ShiprocketRequestError(operationFor(path), 0); });
	const result = await response.json().catch(() => ({})) as T;
	if (!response.ok) throw new ShiprocketRequestError(operationFor(path), response.status);
	return result;
}

export function shiprocketConfigured(): boolean {
	const c = credentials(); return Boolean(c.email && c.password && c.pickup && c.webhookKey);
}

type ExistingShiprocketOrder = {
	id?: unknown;
	channel_order_id?: unknown;
	shipments?: Array<{ id?: unknown; shipment_id?: unknown; awb?: unknown; awb_code?: unknown; courier?: unknown; courier_name?: unknown }>;
};

async function getExistingOrderDetails(token: string, shiprocketOrderId: string): Promise<ExistingShiprocketOrder | null> {
	const result = await api<{ data?: unknown }>(`/orders/show/${encodeURIComponent(shiprocketOrderId)}`, token, undefined, 'GET');
	const detail = result.data && typeof result.data === 'object' ? result.data : result;
	return detail && typeof detail === 'object' ? detail as ExistingShiprocketOrder : null;
}

async function findExistingOrder(token: string, reference: string): Promise<ExistingShiprocketOrder | null> {
	const result = await api<{ data?: unknown }>(`/orders?search=${encodeURIComponent(reference)}`, token, undefined, 'GET');
	const entries = Array.isArray(result.data) ? result.data : [];
	const match = entries.find(item => item && typeof item === 'object'
		&& (item as ExistingShiprocketOrder).channel_order_id === reference) as ExistingShiprocketOrder | undefined;
	return match ?? null;
}

const idString = (value: unknown): string | null => {
	if (typeof value === 'string' && value.trim()) return value.trim();
	if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
	return null;
};

async function createOrRecoverShiprocketOrder(token: string, order: NonNullable<Awaited<ReturnType<typeof getFulfillmentOrder>>>,
	existing: Awaited<ReturnType<typeof getShiprocketShipmentState>>) {
	let shiprocketOrderId = existing?.shiprocketOrderId ?? null;
	let shipmentId = existing?.shipmentId ?? null;
	let awb = existing?.awb ?? null;
	let courier = existing?.courier ?? null;
	let pickupRequested = Boolean(existing?.pickupRequestedAt);

	if (!shiprocketOrderId) {
		const found = await findExistingOrder(token, order.orderNumber);
		if (found) {
			shiprocketOrderId = idString(found.id);
			const shipment = found.shipments?.[0];
			shipmentId = idString(shipment?.id ?? shipment?.shipment_id);
			awb = idString(shipment?.awb_code ?? shipment?.awb);
			courier = idString(shipment?.courier_name ?? shipment?.courier);
		} else {
			const [first, ...rest] = order.name.trim().split(/\s+/);
			try {
				const created = await api<{ order_id?: unknown; shipment_id?: unknown }>('/orders/create/adhoc', token, {
					order_id: order.orderNumber, order_date: order.orderDate, pickup_location: credentials().pickup,
					billing_customer_name: first, billing_last_name: rest.join(' ') || first,
					billing_address: order.line1, billing_address_2: order.line2, billing_city: order.city,
					billing_pincode: order.pincode, billing_state: order.state, billing_country: 'India',
					billing_email: order.email, billing_phone: order.phone, shipping_is_billing: 1,
					// For advance COD, subtotal is the product amount still due to the courier.
					// The separately collected COD charge is recorded in the website invoice.
					payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid', sub_total: order.subtotal,
					length: Number(process.env.SHIPROCKET_PACKAGE_LENGTH_CM || 20),
					breadth: Number(process.env.SHIPROCKET_PACKAGE_BREADTH_CM || 15),
					height: Number(process.env.SHIPROCKET_PACKAGE_HEIGHT_CM || 10),
					weight: Number(process.env.SHIPROCKET_PACKAGE_WEIGHT_KG || 0.5), order_items: order.items,
				});
				shiprocketOrderId = idString(created.order_id);
				shipmentId = idString(created.shipment_id);
			} catch (error) {
				// A prior attempt may have reached Shiprocket before its response was lost.
				const recovered = await findExistingOrder(token, order.orderNumber).catch(() => null);
				if (!recovered) throw error;
				shiprocketOrderId = idString(recovered.id);
				const shipment = recovered.shipments?.[0];
				shipmentId = idString(shipment?.id ?? shipment?.shipment_id);
				awb = idString(shipment?.awb_code ?? shipment?.awb);
				courier = idString(shipment?.courier_name ?? shipment?.courier);
			}
		}
	}
	if (!shiprocketOrderId || !shipmentId) throw new Error('Shiprocket order or shipment ID is unavailable');
	if (!awb) {
		const details = await getExistingOrderDetails(token, shiprocketOrderId);
		const shipment = details?.shipments?.[0];
		shipmentId = idString(shipment?.id ?? shipment?.shipment_id) ?? shipmentId;
		awb = idString(shipment?.awb_code ?? shipment?.awb);
		courier = idString(shipment?.courier_name ?? shipment?.courier) ?? courier;
	}
	await saveShiprocketOrderStage({ orderNumber: order.orderNumber, shiprocketOrderId, shipmentId, awb, courier,
		trackingUrl: awb ? `https://www.shiprocket.in/shipment-tracking/${encodeURIComponent(awb)}` : null });

	if (!awb) {
		const assigned = await api<{ awb_assign_status?: number; response?: { data?: { awb_code?: unknown; courier_name?: unknown } } }>(
			'/courier/assign/awb', token, { shipment_id: shipmentId });
		const assignedData = assigned.response?.data;
		awb = idString(assignedData?.awb_code);
		courier = idString(assignedData?.courier_name);
		if (assigned.awb_assign_status !== 1 || !awb) throw new Error('Shiprocket AWB assignment failed');
		await saveShiprocketOrderStage({ orderNumber: order.orderNumber, shiprocketOrderId, shipmentId, awb, courier,
			trackingUrl: `https://www.shiprocket.in/shipment-tracking/${encodeURIComponent(awb)}` });
	}

	if (!pickupRequested) {
		await api('/courier/generate/pickup', token, { shipment_id: [shipmentId] });
		await markShiprocketPickupRequested(order.orderNumber);
	}
}

async function processClaimedTask(task: NonNullable<Awaited<ReturnType<typeof claimShiprocketFulfillment>>>): Promise<void> {
	let stage = 'configuration';
	try {
		const c = credentials();
		if (!c.email || !c.password || !c.pickup) throw new Error('Shiprocket is not configured');
		stage = 'login';
		const auth = await api<{ token?: string }>('/auth/login', '', { email: c.email, password: c.password });
		if (!auth.token) throw new Error('Shiprocket authentication failed');
		stage = 'load_order';
		const [order, existing] = await Promise.all([
			getFulfillmentOrder(task.orderNumber), getShiprocketShipmentState(task.orderNumber),
		]);
		if (!order) throw new Error('Paid order is missing a complete delivery address');
		stage = 'fulfillment';
		await createOrRecoverShiprocketOrder(auth.token, order, existing);
		stage = 'complete_job';
		await completeShiprocketFulfillment(task.orderId);
	} catch (error) {
		const code = error instanceof ShiprocketRequestError
			? `SHIPROCKET_${error.operation.toUpperCase()}_${error.status || 'NETWORK'}`
			: `SHIPROCKET_${stage.toUpperCase()}_FAILED`;
		await failShiprocketFulfillment(task.orderId, task.attempt, code).catch(() => undefined);
		console.error('Shiprocket fulfillment attempt failed', { orderId: task.orderId, attempt: task.attempt, code });
	}
}

export async function enqueueAndProcessShipment(orderReference: string): Promise<void> {
	await enqueueShiprocketFulfillment(orderReference);
	const task = await claimShiprocketFulfillment(orderReference);
	if (task) await processClaimedTask(task);
}

export async function processShiprocketRetryBatch(limit = 5): Promise<{ processed: number }> {
	let processed = 0;
	for (let i = 0; i < Math.min(10, Math.max(1, limit)); i++) {
		const task = await claimShiprocketFulfillment();
		if (!task) break;
		await processClaimedTask(task);
		processed++;
	}
	return { processed };
}

export async function acceptShiprocketWebhook(headers: Headers, payload: unknown): Promise<boolean> {
	const expected = credentials().webhookKey;
	const received = headers.get('x-api-key') ?? '';
	if (!expected || !received) return false;
	const a = Buffer.from(expected); const b = Buffer.from(received);
	if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
	if (!payload || typeof payload !== 'object') return false;
	const p = payload as Record<string, unknown>;
	const awb = typeof p.awb === 'string' ? p.awb : '';
	const srOrder = String(p.sr_order_id ?? '');
	const statusId = Number(p.shipment_status_id);
	if (awb === '123456' && statusId === 7 && !srOrder) return true;
	const status = statusId === 7 ? 'delivered' : [8, 45].includes(statusId) ? 'cancelled'
		: [9, 10, 14, 40, 46, 75].includes(statusId) ? 'returned' : statusId === 42 ? 'picked_up'
		: [6, 17, 18, 38, 50, 54].includes(statusId) ? 'in_transit' : statusId === 1 ? 'awb_assigned' : '';
	if (!status || (!awb && !srOrder)) return true;
	await updateShipmentFromWebhook({ awb, shiprocketOrderId: srOrder, status });
	return true;
}
