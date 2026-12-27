import type { RowDataPacket } from 'mysql2/promise';
import { getOrderDatabase } from './database.server';
export { createOrderTrackingToken, verifyOrderTrackingToken } from './order-tracking-token';
import { createOrderTrackingToken } from './order-tracking-token';

export async function getOrderNumberForRazorpayOrder(razorpayOrderId: string): Promise<string | null> {
	const [rows] = await getOrderDatabase().execute<RowDataPacket[]>(
		'SELECT order_number FROM orders WHERE razorpay_order_id = ? LIMIT 1', [razorpayOrderId]);
	return rows[0]?.order_number ? String(rows[0].order_number) : null;
}

export async function getCustomerOrderTracking(orderNumber: string) {
	const [rows] = await getOrderDatabase().execute<RowDataPacket[]>(`SELECT o.order_number, o.order_status,
		o.payment_method, o.payment_status, o.prepaid_amount_paise, o.cod_due_paise, o.created_at,
		s.shipment_status, s.awb_code, s.courier_name, s.tracking_url
		FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.order_number = ? LIMIT 1`, [orderNumber]);
	const order = rows[0];
	if (!order) return null;
	const [items] = await getOrderDatabase().execute<RowDataPacket[]>(
		'SELECT product_name, quantity FROM order_items WHERE order_id = (SELECT id FROM orders WHERE order_number = ?) ORDER BY id',
		[orderNumber]);
	return {
		orderNumber: String(order.order_number), orderStatus: String(order.order_status),
		paymentMethod: String(order.payment_method), paymentStatus: String(order.payment_status),
		prepaidAmountPaise: Number(order.prepaid_amount_paise ?? 0), codDuePaise: Number(order.cod_due_paise ?? 0),
		createdAt: new Date(order.created_at).toISOString(),
		shipmentStatus: order.shipment_status ? String(order.shipment_status) : null,
		awb: order.awb_code ? String(order.awb_code) : null,
		courier: order.courier_name ? String(order.courier_name) : null,
		trackingUrl: order.tracking_url ? String(order.tracking_url) : null,
		items: items.map(item => ({ name: String(item.product_name), quantity: Number(item.quantity) })),
	};
}
