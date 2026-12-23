import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { getOrderDatabase } from './database.server';
import type { OrderDelivery } from './order-delivery';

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
