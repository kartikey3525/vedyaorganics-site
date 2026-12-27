import { randomUUID } from 'node:crypto';
import Razorpay from 'razorpay';
import type { Orders } from 'razorpay/dist/types/orders';
import { getProduct, getProductQuantities } from '@/api/ecommerce-api';
import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';
import { clientIdentifier, createRateLimiter } from '@/lib/rate-limit.server';
import { getVedyaGheePriceInPaise, isLocalDevelopmentUrl, isLocalTestJar } from '@/data/site-pricing';
import { localMysqlTestConfigured, localMysqlTestRequested, orderDatabaseEnabled } from '@/lib/database.server';
import { saveCodAdvanceIntent, savePendingPrepaidOrder, type OrderItemSnapshot } from '@/lib/order-repository.server';
import type { OrderDelivery } from '@/lib/order-delivery';
import { COD_CHARGE_PAISE, getCodAmounts } from '@/lib/cod-pricing';

type CreateOrderInput = {
	items?: unknown;
	payment_method?: unknown;
	delivery?: unknown;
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

const deliveryFromInput = (value: unknown): OrderDelivery | null => {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Record<string, unknown>;
	const text = (key: string, max: number): string | null => {
		if (typeof raw[key] !== 'string') return null;
		const result = (raw[key] as string).trim();
		return result && result.length <= max ? result : null;
	};
	const name = text('name', 150);
	const email = text('email', 254)?.toLowerCase() ?? null;
	const rawPhone = text('phone', 30)?.replace(/[^\d]/g, '') ?? '';
	const phone = rawPhone.length === 12 && rawPhone.startsWith('91') ? rawPhone.slice(2)
		: rawPhone.length === 11 && rawPhone.startsWith('0') ? rawPhone.slice(1) : rawPhone;
	const line1 = text('line1', 255);
	const line2 = text('line2', 255);
	const city = text('city', 100);
	const state = text('state', 100);
	const pincode = text('pincode', 6);
	if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[6-9]\d{9}$/.test(phone)
		|| !line1 || !city || !state || !pincode || !/^[1-9]\d{5}$/.test(pincode)) return null;
	return { name, email, phone, line1, line2, city, state, pincode, country: 'IN' };
};

const allowOrderCreation = createRateLimiter({ maxRequests: 8, windowSeconds: 600 });

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	if (!(await allowOrderCreation(clientIdentifier(request)))) return apiError(429, 'Please wait before starting another checkout.');

	const localRequest = isLocalDevelopmentUrl(request.url);
	const localMysqlTest = localRequest && localMysqlTestConfigured();
	if (localRequest && localMysqlTestRequested() && !localMysqlTest) {
		return apiError(503, 'Configure the MySQL order database for the local test.');
	}
	if (!localMysqlTest && !orderDatabaseEnabled()) return apiError(503, 'Order saving is not enabled. Please try again later.');
	if (!process.env.ORDER_TRACKING_SECRET) return apiError(503, 'Secure order tracking is not configured.');

	const input = await readJsonBody<CreateOrderInput>(request);
	const paymentMethod = input.payment_method === undefined ? 'prepaid' : input.payment_method;
	if (paymentMethod !== 'prepaid' && paymentMethod !== 'cod') return apiError(400, 'Choose a valid payment method.');
	const credentials = razorpayCredentials();
	if (!credentials) return apiError(503, 'Online payments are not configured yet.');
	const delivery = paymentMethod === 'cod' ? deliveryFromInput(input.delivery) : null;
	if (paymentMethod === 'cod' && !delivery) return apiError(400, 'Enter complete and valid delivery details for cash on delivery.');
	if (paymentMethod === 'cod' && !localMysqlTest && !orderDatabaseEnabled()) {
		return apiError(503, 'Cash on delivery is temporarily unavailable. Please choose online payment.');
	}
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
		let hasLocalTestJar = false;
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
			if (localRequest && isLocalTestJar(product.title)) hasLocalTestJar = true;

			const unitAmount = getVedyaGheePriceInPaise(
				product.title,
				[variant.title, ...variant.options.map(option => option.value)].join(' '),
				variant.currency,
				localRequest,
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
		if (hasLocalTestJar && !localMysqlTest) {
			return apiError(503, 'Configure the MySQL order database before paying for the local test jar.');
		}
		if (paymentMethod === 'prepaid' && localRequest && credentials?.keyId.startsWith('rzp_live_')
			&& (!hasLocalTestJar || items.length !== 1 || items[0].quantity !== 1 || amount !== 500)) {
			return apiError(400, 'Local live payment testing is limited to one INR 5 jar.');
		}

		const stock = await getProductQuantities({ fields: 'inventory_quantity', product_ids: productIds });
		const stockByVariant = new Map(stock.variants.map(variant => [variant.id, variant.inventory_quantity]));
		for (const item of items) {
			const variant = productById.get(item.productId)?.variants.find(candidate => candidate.id === item.variantId);
			if (variant?.manage_inventory && (stockByVariant.get(item.variantId) ?? 0) < item.quantity) {
				return apiError(409, 'An item in your bag no longer has enough stock. Please update your bag.');
			}
		}

		if (paymentMethod === 'cod' && delivery) {
			const { totalPaise: codTotalPaise, prepaidPaise: depositPaise, codDuePaise } = getCodAmounts(amount);
			const order = await credentials.client.orders.create({
				amount: depositPaise,
				currency: 'INR',
				receipt: `vedya_cod_${randomUUID().replaceAll('-', '').slice(0, 20)}`,
				notes: { store: 'Vedya Organics', checkout_flow: 'cod_advance', order_total_paise: String(codTotalPaise), cod_due_paise: String(codDuePaise) },
			});
			try {
				await saveCodAdvanceIntent({ razorpayOrderId: order.id, totalPaise: codTotalPaise, depositPaise, items: orderItems, delivery });
			} catch {
				console.error('COD advance intent could not be saved', { razorpayOrderId: order.id });
				return apiError(503, 'We could not prepare this COD order. Please try again later.');
			}
			return json({ order_id: order.id, amount: Number(order.amount), currency: order.currency,
				key_id: credentials.keyId, name: 'Vedya Organics', description: `₹${COD_CHARGE_PAISE / 100} advance for cash on delivery` });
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

		if (localMysqlTest || orderDatabaseEnabled()) {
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
