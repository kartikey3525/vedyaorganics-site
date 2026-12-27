import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { getOrderDatabase } from './database.server';
import type { OrderDelivery } from './order-delivery';

export type ShiprocketOrder = {
	orderNumber: string; orderDate: string; name: string; email: string; phone: string; line1: string; line2: string;
	city: string; state: string; pincode: string; paymentMethod: 'prepaid' | 'cod'; subtotal: number;
	items: Array<{ name: string; sku: string; units: number; selling_price: number }>;
};

export type ShiprocketTask = { orderId: string; orderNumber: string; attempt: number };
export type ShiprocketShipmentState = {
	shiprocketOrderId: string | null; shipmentId: string | null; awb: string | null; courier: string | null;
	trackingUrl: string | null; pickupRequestedAt: Date | null;
};

export async function getFulfillmentOrder(orderId: string): Promise<ShiprocketOrder | null> {
	const connection = await getOrderDatabase().getConnection();
	try {
		const [rows] = await connection.execute<RowDataPacket[]>(
			`SELECT o.id, o.order_number, o.created_at, o.customer_name, o.customer_email, o.customer_phone,
			 o.address_line_1, o.address_line_2, o.city, o.state, o.pincode, o.payment_method, o.payment_status, o.order_status,
			 o.total_paise, o.cod_due_paise, o.prepaid_amount_paise, oi.product_name, oi.sku, oi.quantity, oi.unit_price_paise
			 FROM orders o JOIN order_items oi ON oi.order_id = o.id WHERE o.razorpay_order_id = ? OR o.order_number = ?`, [orderId, orderId]);
		if (!rows.length) return null;
		const first = rows[0];
		const prepaidReady = first.payment_method === 'prepaid' && ['paid', 'partially_refunded'].includes(String(first.payment_status));
		const codReady = first.payment_method === 'cod' && first.payment_status === 'pending'
			&& ['confirmed', 'Preparing shipment'].includes(String(first.order_status));
		const advanceReady = first.payment_method === 'cod_advance' && first.payment_status === 'partially_paid'
			&& ['confirmed', 'Preparing shipment'].includes(String(first.order_status))
			&& Number(first.prepaid_amount_paise) > 0
			&& Number(first.total_paise) === Number(first.prepaid_amount_paise) + Number(first.cod_due_paise)
			&& Number(first.cod_due_paise) === rows.reduce((sum, row) => sum + Number(row.quantity) * Number(row.unit_price_paise), 0);
		if ((!prepaidReady && !codReady && !advanceReady) || !first.address_line_1
			|| !first.customer_name || !first.customer_email || !first.customer_phone || !first.city || !first.state
			|| !/^[1-9][0-9]{5}$/.test(String(first.pincode))) return null;
		return { orderNumber: String(first.order_number), orderDate: new Date(first.created_at).toISOString().slice(0, 10),
			name: String(first.customer_name), email: String(first.customer_email), phone: String(first.customer_phone),
			line1: String(first.address_line_1), line2: String(first.address_line_2 ?? ''), city: String(first.city),
			state: String(first.state), pincode: String(first.pincode), paymentMethod: advanceReady ? 'cod' : first.payment_method as 'prepaid' | 'cod',
			subtotal: Number(advanceReady ? first.cod_due_paise : first.total_paise) / 100,
			items: rows.map(row => ({ name: String(row.product_name), sku: String(row.sku ?? row.product_name),
				units: Number(row.quantity), selling_price: Number(row.unit_price_paise) / 100 })) };
	} finally { connection.release(); }
}

export async function saveShiprocketShipment(input: { orderNumber: string; shiprocketOrderId: string; shipmentId: string;
	awb: string; courier: string; trackingUrl: string }): Promise<void> {
	const c = await getOrderDatabase().getConnection();
	try {
		await c.beginTransaction();
		const [orders] = await c.execute<RowDataPacket[]>('SELECT id FROM orders WHERE order_number = ? FOR UPDATE', [input.orderNumber]);
		if (!orders[0]) throw new Error('Order not found');
		await c.execute(`INSERT INTO shipments (order_id, shiprocket_order_id, shiprocket_shipment_id, awb_code,
		 courier_name, shipment_status, tracking_url) VALUES (?, ?, ?, ?, ?, 'awb_assigned', ?)
		 ON DUPLICATE KEY UPDATE shiprocket_order_id = COALESCE(shiprocket_order_id, VALUES(shiprocket_order_id)),
		 shiprocket_shipment_id = COALESCE(shiprocket_shipment_id, VALUES(shiprocket_shipment_id)),
		 awb_code = COALESCE(awb_code, VALUES(awb_code)), courier_name = COALESCE(courier_name, VALUES(courier_name)),
		 tracking_url = COALESCE(tracking_url, VALUES(tracking_url))`,
		[orders[0].id, input.shiprocketOrderId, input.shipmentId, input.awb, input.courier, input.trackingUrl]);
		await c.execute(`UPDATE orders SET order_status = 'Preparing shipment' WHERE id = ? AND payment_status = 'paid'`, [orders[0].id]);
		await c.execute(`INSERT INTO order_status_history (order_id, status) SELECT ?, 'Preparing shipment' WHERE NOT EXISTS
		 (SELECT 1 FROM order_status_history WHERE order_id = ? AND status = 'Preparing shipment')`, [orders[0].id, orders[0].id]);
		await c.commit();
	} catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}

export async function getShiprocketShipmentState(razorpayOrderId: string): Promise<ShiprocketShipmentState | null> {
	const [rows] = await getOrderDatabase().execute<RowDataPacket[]>(`SELECT s.shiprocket_order_id, s.shiprocket_shipment_id,
		s.awb_code, s.courier_name, s.tracking_url, s.pickup_requested_at FROM shipments s
		JOIN orders o ON o.id = s.order_id WHERE o.razorpay_order_id = ? OR o.order_number = ? LIMIT 1`, [razorpayOrderId, razorpayOrderId]);
	const row = rows[0];
	return row ? { shiprocketOrderId: row.shiprocket_order_id ? String(row.shiprocket_order_id) : null,
		shipmentId: row.shiprocket_shipment_id ? String(row.shiprocket_shipment_id) : null,
		awb: row.awb_code ? String(row.awb_code) : null, courier: row.courier_name ? String(row.courier_name) : null,
		trackingUrl: row.tracking_url ? String(row.tracking_url) : null,
		pickupRequestedAt: row.pickup_requested_at ? new Date(row.pickup_requested_at) : null } : null;
}

export async function saveShiprocketOrderStage(input: { orderNumber: string; shiprocketOrderId: string;
	shipmentId: string; awb?: string | null; courier?: string | null; trackingUrl?: string | null }): Promise<void> {
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		const [orders] = await connection.execute<RowDataPacket[]>('SELECT id FROM orders WHERE order_number = ? FOR UPDATE', [input.orderNumber]);
		if (!orders[0]) throw new Error('Paid order not found');
		await connection.execute(`INSERT INTO shipments (order_id, shiprocket_order_id, shiprocket_shipment_id, awb_code,
			courier_name, shipment_status, tracking_url) VALUES (?, ?, ?, ?, ?, ?, ?)
			ON DUPLICATE KEY UPDATE shiprocket_order_id = COALESCE(shiprocket_order_id, VALUES(shiprocket_order_id)),
			shiprocket_shipment_id = COALESCE(shiprocket_shipment_id, VALUES(shiprocket_shipment_id)),
			awb_code = COALESCE(VALUES(awb_code), awb_code), courier_name = COALESCE(VALUES(courier_name), courier_name),
			shipment_status = IF(VALUES(awb_code) IS NULL, shipment_status, 'awb_assigned'),
			tracking_url = COALESCE(VALUES(tracking_url), tracking_url)`,
		[orders[0].id, input.shiprocketOrderId, input.shipmentId, input.awb ?? null, input.courier ?? null,
			input.awb ? 'awb_assigned' : 'created', input.trackingUrl ?? null]);
		if (input.awb) {
			await connection.execute(`UPDATE orders SET order_status = 'Preparing shipment' WHERE id = ? AND
				((payment_method = 'prepaid' AND payment_status IN ('paid', 'partially_refunded'))
				OR (payment_method = 'cod' AND payment_status = 'pending')
				OR (payment_method = 'cod_advance' AND payment_status = 'partially_paid'))`, [orders[0].id]);
			await connection.execute(`INSERT INTO order_status_history (order_id, status) SELECT ?, 'Preparing shipment' WHERE NOT EXISTS
				(SELECT 1 FROM order_status_history WHERE order_id = ? AND status = 'Preparing shipment')`, [orders[0].id, orders[0].id]);
		}
		await connection.commit();
	} catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}

export async function markShiprocketPickupRequested(orderNumber: string): Promise<void> {
	await getOrderDatabase().execute('UPDATE shipments s JOIN orders o ON o.id = s.order_id SET s.pickup_requested_at = COALESCE(s.pickup_requested_at, CURRENT_TIMESTAMP) WHERE o.order_number = ?', [orderNumber]);
}

export async function enqueueShiprocketFulfillment(razorpayOrderId: string): Promise<void> {
	const order = await getFulfillmentOrder(razorpayOrderId);
	if (!order) throw new Error('Paid order is missing a complete delivery address');
	const connection = await getOrderDatabase().getConnection();
	try {
		const [rows] = await connection.execute<RowDataPacket[]>(
			"SELECT id FROM orders WHERE (razorpay_order_id = ? OR order_number = ?) AND ((payment_method = 'prepaid' AND payment_status IN ('paid', 'partially_refunded')) OR (payment_method = 'cod' AND payment_status = 'pending' AND order_status IN ('confirmed', 'Preparing shipment')) OR (payment_method = 'cod_advance' AND payment_status = 'partially_paid' AND order_status IN ('confirmed', 'Preparing shipment'))) LIMIT 1",
			[razorpayOrderId, razorpayOrderId]);
		if (!rows[0]) throw new Error('Order is not eligible for prepaid fulfillment');
		await connection.execute(`INSERT INTO fulfillment_jobs (order_id, state) VALUES (?, 'pending')
			ON DUPLICATE KEY UPDATE order_id = VALUES(order_id)`, [rows[0].id]);
	} finally { connection.release(); }
}

export async function claimShiprocketFulfillment(razorpayOrderId?: string): Promise<ShiprocketTask | null> {
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		const specific = razorpayOrderId ? 'AND (o.razorpay_order_id = ? OR o.order_number = ?)' : '';
		const params = razorpayOrderId ? [razorpayOrderId, razorpayOrderId] : [];
		const [rows] = await connection.execute<RowDataPacket[]>(`SELECT j.id, j.order_id, j.attempt_count, o.order_number
			FROM fulfillment_jobs j JOIN orders o ON o.id = j.order_id
			WHERE ((o.payment_method = 'prepaid' AND o.payment_status IN ('paid', 'partially_refunded'))
			OR (o.payment_method = 'cod' AND o.payment_status = 'pending' AND o.order_status IN ('confirmed', 'Preparing shipment'))
			OR (o.payment_method = 'cod_advance' AND o.payment_status = 'partially_paid' AND o.order_status IN ('confirmed', 'Preparing shipment')))
			AND j.attempt_count < 10
			AND ((j.state IN ('pending', 'failed') AND (j.next_attempt_at IS NULL OR j.next_attempt_at <= CURRENT_TIMESTAMP))
			OR (j.state = 'processing' AND j.lease_expires_at < CURRENT_TIMESTAMP)) ${specific}
			ORDER BY j.created_at ASC LIMIT 1 FOR UPDATE`, params);
		const row = rows[0];
		if (!row) { await connection.commit(); return null; }
		const attempt = Number(row.attempt_count) + 1;
		await connection.execute(`UPDATE fulfillment_jobs SET state = 'processing', attempt_count = ?,
			next_attempt_at = NULL, lease_expires_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE), last_error_code = NULL WHERE id = ?`,
		[attempt, row.id]);
		await connection.commit();
		return { orderId: String(row.order_id), orderNumber: String(row.order_number), attempt };
	} catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
}

export async function completeShiprocketFulfillment(orderId: string): Promise<void> {
	await getOrderDatabase().execute("UPDATE fulfillment_jobs SET state = 'complete', lease_expires_at = NULL, next_attempt_at = NULL, last_error_code = NULL WHERE order_id = ?", [orderId]);
}

export async function failShiprocketFulfillment(orderId: string, attempt: number, errorCode = 'SHIPROCKET_ATTEMPT_FAILED'): Promise<void> {
	const delayMinutes = Math.min(60, 2 ** Math.max(0, attempt - 1));
	await getOrderDatabase().execute(`UPDATE fulfillment_jobs SET state = 'failed', lease_expires_at = NULL,
		next_attempt_at = IF(attempt_count >= 10, NULL, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? MINUTE)),
		last_error_code = ? WHERE order_id = ?`, [delayMinutes, errorCode, orderId]);
}

export async function updateShipmentFromWebhook(input: { awb: string; shiprocketOrderId: string; status: string; trackingUrl?: string }): Promise<void> {
	const c = await getOrderDatabase().getConnection();
	try {
		await c.beginTransaction();
		const [rows] = await c.execute<RowDataPacket[]>(`SELECT s.id, s.order_id, s.shipment_status FROM shipments s
		 WHERE s.awb_code = ? OR s.shiprocket_order_id = ? FOR UPDATE`, [input.awb, input.shiprocketOrderId]);
		if (!rows[0]) { await c.rollback(); return; }
		const orderId = rows[0].order_id;
		const current = String(rows[0].shipment_status);
		const priority: Record<string, number> = { pending: 0, created: 1, awb_assigned: 2, picked_up: 3,
		 in_transit: 4, delivered: 5, cancelled: 6, returned: 7 };
		if ((priority[input.status] ?? 0) > (priority[current] ?? 0)) {
			await c.execute('UPDATE shipments SET shipment_status = ?, tracking_url = COALESCE(?, tracking_url) WHERE id = ?',
				[input.status, input.trackingUrl ?? null, rows[0].id]);
			const websiteStatus = input.status === 'in_transit' ? 'In transit' : input.status === 'awb_assigned' || input.status === 'created' ? 'Preparing shipment' : input.status === 'picked_up' ? 'Picked up' : input.status[0].toUpperCase() + input.status.slice(1);
			await c.execute('UPDATE orders SET order_status = ? WHERE id = ?', [websiteStatus, orderId]);
			await c.execute('INSERT INTO order_status_history (order_id, status) VALUES (?, ?)', [orderId, websiteStatus]);
		}
		await c.commit();
	} catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}

export type OrderItemSnapshot = {
	productId: string;
	variantId: string;
	name: string;
	sku: string;
	quantity: number;
	unitPricePaise: number;
};

export async function savePendingPrepaidOrder(input: {
	razorpayOrderId: string;
	totalPaise: number;
	items: OrderItemSnapshot[];
}): Promise<void> {
	const id = randomUUID();
	const orderNumber = `VEDYA-${id.replaceAll('-', '').toUpperCase()}`;
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		await connection.execute(
			`INSERT INTO orders (id, order_number, payment_method, total_paise, razorpay_order_id)
			 VALUES (?, ?, 'prepaid', ?, ?)`,
			[id, orderNumber, input.totalPaise, input.razorpayOrderId],
		);
		for (const item of input.items) {
			await connection.execute(
				`INSERT INTO order_items (order_id, product_id, variant_id, product_name, sku, quantity, unit_price_paise, line_total_paise)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				[id, item.productId, item.variantId, item.name, item.sku, item.quantity,
					item.unitPricePaise, item.unitPricePaise * item.quantity],
			);
		}
		await connection.execute('INSERT INTO order_status_history (order_id, status) VALUES (?, ?)', [id, 'pending']);
		await connection.commit();
	} catch (error) {
		await connection.rollback();
		throw error;
	} finally {
		connection.release();
	}
}

export async function saveCodAdvanceIntent(input: {
	razorpayOrderId: string; totalPaise: number; depositPaise: number;
	items: OrderItemSnapshot[]; delivery: OrderDelivery;
}): Promise<void> {
	const id = randomUUID();
	const orderNumber = `VEDYA-${id.replaceAll('-', '').toUpperCase()}`;
	await getOrderDatabase().execute(`DELETE FROM cod_advance_intents WHERE expires_at < DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 30 DAY)`);
	await getOrderDatabase().execute(`INSERT INTO cod_advance_intents
		(id, order_number, razorpay_order_id, total_paise, deposit_paise, delivery_json, items_json, status, expires_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 24 HOUR))`,
	[id, orderNumber, input.razorpayOrderId, input.totalPaise, input.depositPaise,
		JSON.stringify(input.delivery), JSON.stringify(input.items)]);
}

/** Materialize the actual COD order only after Razorpay has captured the advance. Safe for callback/webhook retries. */
export async function completeCodAdvancePayment(input: {
	razorpayOrderId: string; razorpayPaymentId: string; depositPaise: number;
}): Promise<string | null> {
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		const [rows] = await connection.execute<RowDataPacket[]>(
			'SELECT * FROM cod_advance_intents WHERE razorpay_order_id = ? FOR UPDATE', [input.razorpayOrderId]);
		const intent = rows[0];
		if (!intent) { await connection.commit(); return null; }
		if (Number(intent.deposit_paise) !== input.depositPaise) throw new Error('COD advance amount did not match intent');
		if (intent.status === 'completed') {
			const [orders] = await connection.execute<RowDataPacket[]>(
				'SELECT razorpay_payment_id FROM orders WHERE order_number = ? LIMIT 1', [intent.order_number]);
			if (!orders[0] || String(orders[0].razorpay_payment_id) !== input.razorpayPaymentId) {
				throw new Error('COD advance already finalized with a different payment');
			}
			await connection.commit();
			return String(intent.order_number);
		}
		if (intent.status !== 'pending') throw new Error('COD advance intent is no longer active');
		const delivery = (typeof intent.delivery_json === 'string' ? JSON.parse(intent.delivery_json) : intent.delivery_json) as OrderDelivery;
		const items = (typeof intent.items_json === 'string' ? JSON.parse(intent.items_json) : intent.items_json) as OrderItemSnapshot[];
		const totalPaise = Number(intent.total_paise);
		const duePaise = totalPaise - input.depositPaise;
		if (!Number.isSafeInteger(totalPaise) || duePaise < 0 || !Array.isArray(items) || items.length < 1) {
			throw new Error('COD advance intent data is invalid');
		}
		await connection.execute(`INSERT INTO orders (id, order_number, customer_name, customer_email, customer_phone,
			address_line_1, address_line_2, city, state, pincode, country, payment_method, payment_status, order_status,
			total_paise, prepaid_amount_paise, cod_due_paise, razorpay_order_id, razorpay_payment_id)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cod_advance', 'partially_paid', 'confirmed', ?, ?, ?, ?, ?)`,
		[String(intent.id), String(intent.order_number), delivery.name, delivery.email, delivery.phone, delivery.line1,
			delivery.line2, delivery.city, delivery.state, delivery.pincode, delivery.country, totalPaise,
			input.depositPaise, duePaise, input.razorpayOrderId, input.razorpayPaymentId]);
		for (const item of items) {
			await connection.execute(`INSERT INTO order_items (order_id, product_id, variant_id, product_name, sku, quantity, unit_price_paise, line_total_paise)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			[String(intent.id), item.productId, item.variantId, item.name, item.sku, item.quantity, item.unitPricePaise, item.unitPricePaise * item.quantity]);
		}
		await connection.execute("INSERT INTO order_status_history (order_id, status) VALUES (?, 'COD advance paid; balance due on delivery')", [String(intent.id)]);
		// Only queue orders whose product subtotal equals the courier collection amount.
		// Older orders used the advance as a deduction and need individual reconciliation.
		const itemTotal = items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0);
		if (duePaise === itemTotal) {
			await connection.execute("INSERT INTO fulfillment_jobs (order_id, state) VALUES (?, 'pending')", [String(intent.id)]);
		}
		await connection.execute("UPDATE cod_advance_intents SET status = 'completed', delivery_json = NULL, items_json = NULL WHERE id = ?", [String(intent.id)]);
		await connection.commit();
		return String(intent.order_number);
	} catch (error) {
		await connection.rollback();
		throw error;
	} finally { connection.release(); }
}

export async function markCodAdvancePaymentFailed(input: { razorpayOrderId: string; depositPaise: number }): Promise<boolean> {
	// A failed attempt does not fail the Razorpay order; another attempt may still capture.
	const [rows] = await getOrderDatabase().execute<RowDataPacket[]>(
		'SELECT id FROM cod_advance_intents WHERE razorpay_order_id = ? AND deposit_paise = ? LIMIT 1',
		[input.razorpayOrderId, input.depositPaise]);
	return Boolean(rows[0]);
}

export async function recordCapturedPayment(input: {
	razorpayOrderId: string;
	razorpayPaymentId: string;
	totalPaise: number;
	delivery: OrderDelivery | null;
}): Promise<void> {
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		const [rows] = await connection.execute<RowDataPacket[]>(
			'SELECT id, total_paise, payment_status, razorpay_payment_id FROM orders WHERE razorpay_order_id = ? FOR UPDATE',
			[input.razorpayOrderId],
		);
		const order = rows[0];
		if (!order || Number(order.total_paise) !== input.totalPaise) throw new Error('Order record does not match payment');
		if (order.payment_status === 'paid' || order.payment_status === 'partially_refunded' || order.payment_status === 'refunded') {
			if (order.razorpay_payment_id !== input.razorpayPaymentId) throw new Error('Order already has a different payment');
		} else {
			await connection.execute(
				`UPDATE orders SET payment_status = 'paid', order_status = 'confirmed', razorpay_payment_id = ? WHERE id = ?`,
				[input.razorpayPaymentId, order.id],
			);
			await connection.execute('INSERT INTO order_status_history (order_id, status) VALUES (?, ?)', [order.id, 'confirmed']);
		}
		if (input.delivery) {
			const d = input.delivery;
			await connection.execute(
				`UPDATE orders SET customer_name = ?, customer_email = ?, customer_phone = ?, address_line_1 = ?,
				 address_line_2 = ?, city = ?, state = ?, pincode = ?, country = ? WHERE id = ? AND address_line_1 IS NULL`,
				[d.name, d.email, d.phone, d.line1, d.line2, d.city, d.state, d.pincode, d.country, order.id],
			);
		}
		await connection.commit();
	} catch (error) {
		await connection.rollback();
		throw error;
	} finally {
		connection.release();
	}
}

export async function recordFailedPayment(input: {
	razorpayOrderId: string;
	razorpayPaymentId: string;
	totalPaise: number;
}): Promise<void> {
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		const [rows] = await connection.execute<RowDataPacket[]>(
			'SELECT id, total_paise, payment_status, razorpay_payment_id FROM orders WHERE razorpay_order_id = ? FOR UPDATE',
			[input.razorpayOrderId],
		);
		const order = rows[0];
		if (!order || Number(order.total_paise) !== input.totalPaise) throw new Error('Order record does not match failed payment');
		if (order.razorpay_payment_id && order.razorpay_payment_id !== input.razorpayPaymentId) {
			throw new Error('Order already has a different payment');
		}
		if (order.payment_status === 'pending') {
			await connection.execute("UPDATE orders SET payment_status = 'failed', order_status = 'Payment failed' WHERE id = ?", [order.id]);
			await connection.execute(
				"INSERT INTO order_status_history (order_id, status) SELECT ?, 'Payment failed' WHERE NOT EXISTS (SELECT 1 FROM order_status_history WHERE order_id = ? AND status = 'Payment failed')",
				[order.id, order.id],
			);
		}
		await connection.commit();
	} catch (error) {
		await connection.rollback();
		throw error;
	} finally {
		connection.release();
	}
}

export async function recordRefundTotal(input: { razorpayOrderId: string; refundedPaise: number }): Promise<void> {
	const connection = await getOrderDatabase().getConnection();
	try {
		await connection.beginTransaction();
		const [rows] = await connection.execute<RowDataPacket[]>(
			'SELECT id, total_paise, refunded_paise, payment_status FROM orders WHERE razorpay_order_id = ? FOR UPDATE',
			[input.razorpayOrderId],
		);
		const order = rows[0];
		if (!order || order.payment_status === 'pending' || order.payment_status === 'failed') {
			throw new Error('Refund does not match a captured order');
		}
		const totalPaise = Number(order.total_paise);
		const previousRefundPaise = Number(order.refunded_paise);
		if (!Number.isSafeInteger(input.refundedPaise) || input.refundedPaise < previousRefundPaise || input.refundedPaise > totalPaise) {
			throw new Error('Invalid cumulative refund amount');
		}
		if (input.refundedPaise > previousRefundPaise) {
			const status = input.refundedPaise === totalPaise ? 'refunded' : 'partially_refunded';
			const label = status === 'refunded' ? 'Refunded' : 'Partially refunded';
			await connection.execute('UPDATE orders SET refunded_paise = ?, payment_status = ?, order_status = ? WHERE id = ?',
				[input.refundedPaise, status, label, order.id]);
			await connection.execute('INSERT INTO order_status_history (order_id, status) VALUES (?, ?)', [order.id, label]);
		}
		await connection.commit();
	} catch (error) {
		await connection.rollback();
		throw error;
	} finally {
		connection.release();
	}
}
