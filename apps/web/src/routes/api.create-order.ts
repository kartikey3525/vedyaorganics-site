import { randomUUID } from 'node:crypto';
import Razorpay from 'razorpay';
import type { Orders } from 'razorpay/dist/types/orders';
import { getProduct, getProductQuantities } from '@/api/ecommerce-api';
import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';
import { clientIdentifier, createRateLimiter } from '@/lib/rate-limit.server';
import { getVedyaGheePriceInPaise } from '@/data/site-pricing';
import { orderDatabaseEnabled } from '@/lib/database.server';
import { savePendingPrepaidOrder, type OrderItemSnapshot } from '@/lib/order-repository.server';

type CreateOrderInput = {
	items?: unknown;
};

type RequestedItem = {
	productId: string;
	variantId: string;
	quantity: number;
};

type MagicCheckoutLineItem = Pick<Orders.LineItems,
	'type' | 'sku' | 'variant_id' | 'price' | 'offer_price' | 'tax_amount' | 'quantity' | 'name' | 'description'
> & Partial<Pick<Orders.LineItems, 'weight' | 'dimensions' | 'image_url' | 'product_url'>>;

const validId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,120}$/.test(value);

const validRequestedItem = (value: unknown): value is RequestedItem => {
	if (!value || typeof value !== 'object') return false;

	const item = value as Record<string, unknown>;

	return validId(item.productId)
		&& validId(item.variantId)
		&& Number.isInteger(item.quantity)
		&& Number(item.quantity) >= 1
		&& Number(item.quantity) <= 50;
};

const razorpayCredentials = () => {
	const keyId = process.env.RAZORPAY_KEY_ID;
	const keySecret = process.env.RAZORPAY_KEY_SECRET;

	if (!keyId || !keySecret) return null;

	return { keyId, client: new Razorpay({ key_id: keyId, key_secret: keySecret }) };
};

const statusCodeOf = (error: unknown): number | undefined => {
	if (!error || typeof error !== 'object' || !('statusCode' in error)) return undefined;

	const status = Number(error.statusCode);
	return Number.isInteger(status) ? status : undefined;
};

const allowOrderCreation = createRateLimiter({ maxRequests: 8, windowSeconds: 600 });

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	if (!(await allowOrderCreation(clientIdentifier(request)))) return apiError(429, 'Please wait before starting another checkout.');

	const credentials = razorpayCredentials();
	if (!credentials) return apiError(503, 'Online payments are not configured yet.');

	const input = await readJsonBody<CreateOrderInput>(request);
	if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 20
		|| !input.items.every(validRequestedItem)) {
		return apiError(400, 'Your bag contains invalid items. Please review it and try again.');
	}
	const combinedItems = new Map<string, RequestedItem>();
	for (const item of input.items) {
		const key = `${item.productId}:${item.variantId}`;
		const existing = combinedItems.get(key);
		const quantity = (existing?.quantity ?? 0) + item.quantity;
		if (quantity > 50) return apiError(400, 'An item quantity is higher than the checkout limit.');
		combinedItems.set(key, { ...item, quantity });
	}
	const items = [...combinedItems.values()];

	try {
		const productIds = [...new Set(items.map(item => item.productId))];
		const products = await Promise.all(productIds.map(async productId => [productId, await getProduct(productId)] as const));
		const productById = new Map(products);
		let amount = 0;
		const orderLines: string[] = [];
		const orderItems: OrderItemSnapshot[] = [];
		const razorpayLineItems: MagicCheckoutLineItem[] = [];

		for (const item of items) {
			const product = productById.get(item.productId);
			const variant = product?.variants.find(candidate => candidate.id === item.variantId);

			if (!product || !product.purchasable || !variant || variant.booking_event || variant.donation) {
				return apiError(400, 'An item in your bag is unavailable. Please refresh the bag and try again.');
			}

			if (variant.currency.toUpperCase() !== 'INR') {
				return apiError(422, 'Razorpay checkout is currently available for INR orders only.');
			}

			const unitAmount = getVedyaGheePriceInPaise(
				product.title,
				[variant.title, ...variant.options.map(option => option.value)].join(' '),
				variant.currency,
			)
				?? variant.sale_price_in_cents ?? variant.price_in_cents;
			if (!Number.isSafeInteger(unitAmount) || unitAmount < 0) {
				return apiError(422, 'We could not confirm the current price for an item.');
			}

			amount += unitAmount * item.quantity;
			const itemDescription = `${product.title} ${variant.title}`.trim();
			orderLines.push(`${item.quantity} x ${itemDescription}`);
			const lineNumber = razorpayLineItems.length + 1;
			const safeProductId = item.productId.replace(/[^A-Za-z0-9]/g, '').slice(0, 48) || `product${lineNumber}`;
			const safeVariantId = item.variantId.replace(/[^A-Za-z0-9]/g, '').slice(0, 48) || `variant${lineNumber}`;
			orderItems.push({ productId: item.productId, variantId: item.variantId, name: itemDescription.slice(0, 255),
				sku: `${safeProductId}${safeVariantId}`.slice(0, 96), quantity: item.quantity, unitPricePaise: unitAmount });
			razorpayLineItems.push({
				type: 'e-commerce',
				sku: `${safeProductId}${safeVariantId}`.slice(0, 96),
				variant_id: safeVariantId,
				price: String(variant.price_in_cents),
				offer_price: String(unitAmount),
				tax_amount: 0,
				quantity: item.quantity,
				name: product.title.slice(0, 120),
				description: variant.title.slice(0, 256),
				weight: String(variant.weight ?? 0),
				...(product.image && { image_url: product.image }),
				product_url: new URL(`/product/${encodeURIComponent(product.url_handle)}`, request.url).toString(),
			});
		}

		if (!Number.isSafeInteger(amount) || amount < 100) {
			return apiError(422, 'The minimum Razorpay payment is ₹1.00.');
		}

		const stock = await getProductQuantities({ fields: 'inventory_quantity', product_ids: productIds });
		const stockByVariant = new Map(stock.variants.map(variant => [variant.id, variant.inventory_quantity]));
		for (const item of items) {
			const variant = productById.get(item.productId)?.variants.find(candidate => candidate.id === item.variantId);
			if (variant?.manage_inventory && (stockByVariant.get(item.variantId) ?? 0) < item.quantity) {
				return apiError(409, 'An item in your bag no longer has enough stock. Please update your bag.');
			}
		}

		const order = await credentials.client.orders.create({
			amount,
			currency: 'INR',
			receipt: `vedya_${randomUUID().replaceAll('-', '').slice(0, 24)}`,
			line_items_total: amount,
			line_items: razorpayLineItems as unknown as Orders.LineItems[],
			notes: {
				items: orderLines.join('; ').slice(0, 256),
				store: 'Vedya Organics',
			},
		});

		if (orderDatabaseEnabled()) {
			try {
				await savePendingPrepaidOrder({ razorpayOrderId: order.id, totalPaise: amount, items: orderItems });
			} catch {
				console.error('Order database write failed during checkout creation', { orderId: order.id });
				return apiError(503, 'We could not save this order. Please try again later.');
			}
		}

		return json({
			order_id: order.id,
			amount: Number(order.amount),
			currency: order.currency,
			key_id: credentials.keyId,
			name: 'Vedya Organics',
			description: orderLines.join(', ').slice(0, 120),
		});
	} catch (error) {
		if (statusCodeOf(error) === 401) return apiError(401, 'Razorpay rejected the server credentials. Check the configured API keys.');

		return apiError(500, 'We could not start secure checkout. Please try again shortly.');
	}
});
