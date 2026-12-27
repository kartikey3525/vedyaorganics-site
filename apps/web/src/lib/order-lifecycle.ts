export type PaymentMethod = 'prepaid' | 'cod' | 'cod_advance';
export type PaymentStatus = 'pending' | 'failed' | 'paid' | 'partially_paid' | 'partially_refunded' | 'refunded';
export type ShipmentStatus = 'pending' | 'created' | 'awb_assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled' | 'returned';

export type OrderLifecycle = {
	method: PaymentMethod;
	totalPaise: number;
	payment: PaymentStatus;
	refundedPaise: number;
	codConfirmed: boolean;
	shipment: ShipmentStatus;
};

// These are business events. Provider payloads must be translated by the caller.
export type OrderEvent =
	| { type: 'payment_succeeded' }
	| { type: 'payment_failed' }
	| { type: 'refund_total_updated'; refundedPaise: number }
	| { type: 'cod_confirmed' }
	| { type: 'cod_collected' }
	| { type: 'shipment_updated'; status: Exclude<ShipmentStatus, 'pending'> };

export function createOrderLifecycle(method: PaymentMethod, totalPaise: number): OrderLifecycle {
	if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) throw new RangeError('Invalid order total');
	return { method, totalPaise, payment: 'pending', refundedPaise: 0, codConfirmed: false, shipment: 'pending' };
}

const shipmentProgress: Record<ShipmentStatus, number> = {
	pending: 0, created: 1, awb_assigned: 2, picked_up: 3, in_transit: 4,
	delivered: 5, cancelled: 6, returned: 6,
};

export function applyOrderEvent(order: OrderLifecycle, event: OrderEvent): OrderLifecycle {
	switch (event.type) {
		case 'payment_succeeded':
			return (order.method === 'prepaid' || order.method === 'cod_advance') && (order.payment === 'pending' || order.payment === 'failed')
				? { ...order, payment: order.method === 'cod_advance' ? 'partially_paid' : 'paid' } : order;
		case 'payment_failed':
			return (order.method === 'prepaid' || order.method === 'cod_advance') && order.payment === 'pending' ? { ...order, payment: 'failed' } : order;
		case 'refund_total_updated':
			if (order.payment !== 'paid' && order.payment !== 'partially_refunded') return order;
			if (!Number.isSafeInteger(event.refundedPaise) || event.refundedPaise <= order.refundedPaise
				|| event.refundedPaise > order.totalPaise) return order;
			return { ...order, refundedPaise: event.refundedPaise,
				payment: event.refundedPaise === order.totalPaise ? 'refunded' : 'partially_refunded' };
		case 'cod_confirmed':
			return order.method === 'cod' && !order.codConfirmed ? { ...order, codConfirmed: true } : order;
		case 'cod_collected':
			return order.method === 'cod' && order.codConfirmed && order.payment === 'pending'
				? { ...order, payment: 'paid' } : order;
		case 'shipment_updated': {
			const current = order.shipment;
			if (current === 'cancelled' || current === 'returned') return order;
			if (current === 'delivered' && event.status !== 'returned') return order;
			if (shipmentProgress[event.status] <= shipmentProgress[current]) return order;
			return { ...order, shipment: event.status };
		}
	}
}

// Eligibility only. Creating a shipment also requires a durable order record.
export function isReadyForFulfillment(order: OrderLifecycle): boolean {
	return order.shipment === 'pending' && (order.method === 'prepaid'
		? order.payment === 'paid' : order.method === 'cod' && order.codConfirmed);
}

export function getWebsiteOrderStatus(order: OrderLifecycle): string {
	if (order.shipment === 'returned') return 'Returned';
	if (order.shipment === 'cancelled') return 'Cancelled';
	if (order.payment === 'refunded') return 'Refunded';
	if (order.shipment === 'delivered') return 'Delivered';
	if (order.shipment === 'in_transit') return 'In transit';
	if (order.shipment === 'picked_up') return 'Picked up';
	if (order.shipment === 'awb_assigned' || order.shipment === 'created') return 'Preparing shipment';
	if (order.payment === 'failed') return 'Payment failed';
	if (isReadyForFulfillment(order)) return 'Confirmed';
	return 'Pending';
}
