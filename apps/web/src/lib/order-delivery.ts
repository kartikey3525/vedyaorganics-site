export type OrderDelivery = {
	name: string;
	email: string | null;
	phone: string | null;
	line1: string;
	line2: string | null;
	city: string;
	state: string;
	pincode: string;
	country: 'IN';
};

const object = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? value as Record<string, unknown> : {};
const text = (value: unknown, max: number): string | null => {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed && trimmed.length <= max ? trimmed : null;
};

// Magic Checkout may include shipping details on the fetched order. Standard
// Checkout orders may omit them, so leave delivery unset when incomplete.
export function getOrderDelivery(order: unknown): OrderDelivery | null {
	const customer = object(object(order).customer_details);
	const address = object(customer.shipping_address);
	const name = text(address.name, 150);
	const line1 = text(address.line1, 255);
	const city = text(address.city, 100);
	const state = text(address.state, 100);
	const pincode = text(address.zipcode, 6);
	const country = text(address.country, 2)?.toUpperCase();
	if (!name || !line1 || !city || !state || !pincode || !/^[1-9]\d{5}$/.test(pincode) || country !== 'IN') return null;
	return { name, line1, line2: text(address.line2, 255), city, state, pincode, country,
		email: text(customer.email, 254), phone: text(address.contact, 20) ?? text(customer.contact, 20) };
}
