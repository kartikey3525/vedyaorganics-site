export type SavedOrder = { orderNumber: string; token: string; savedAt: number };

const storageKey = 'vedya.savedOrders.v1';
const validOrder = (value: unknown): value is SavedOrder => {
	if (!value || typeof value !== 'object') return false;
	const order = value as Partial<SavedOrder>;
	return typeof order.orderNumber === 'string' && /^VEDYA-[A-F0-9]{32}$/.test(order.orderNumber)
		&& typeof order.token === 'string' && /^[a-f0-9]{64}$/i.test(order.token)
		&& typeof order.savedAt === 'number' && Number.isFinite(order.savedAt);
};

export function readSavedOrders(): SavedOrder[] {
	try {
		const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
		return Array.isArray(value) ? value.filter(validOrder).slice(0, 20) : [];
	} catch { return []; }
}

export function saveOrderLink(orderNumber: string, token: string): boolean {
	const entry = { orderNumber, token, savedAt: Date.now() };
	if (!validOrder(entry)) return false;
	try {
		const orders = [entry, ...readSavedOrders().filter(order => order.orderNumber !== orderNumber)].slice(0, 20);
		window.localStorage.setItem(storageKey, JSON.stringify(orders));
		return true;
	} catch { return false; }
}

export function removeSavedOrder(orderNumber: string): SavedOrder[] {
	const orders = readSavedOrders().filter(order => order.orderNumber !== orderNumber);
	try { window.localStorage.setItem(storageKey, JSON.stringify(orders)); } catch { /* Storage may be unavailable. */ }
	return orders;
}

export function savedOrderHref(order: Pick<SavedOrder, 'orderNumber' | 'token'>): string {
	return `/track-order?order=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(order.token)}`;
}
