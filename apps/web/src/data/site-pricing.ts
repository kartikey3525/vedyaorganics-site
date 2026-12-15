/** INR paise. These site prices are authoritative for storefront and Razorpay checkout. */
const VEDYA_GHEE_PRICES = new Map<number, number>([
	[250, 81_000],
	[500, 157_900],
]);

/** Return a site price for the requested ghee jar size, or null for other products. */
export function getVedyaGheePriceInPaise(
	productTitle: string,
	variantTitle = '',
	currency = 'INR',
): number | null {
	if (currency.toUpperCase() !== 'INR' || !/ghee/i.test(productTitle)) return null;

	const details = `${productTitle} ${variantTitle}`;
	const size = details.match(/(?:^|\D)(250|500)\s*ml\b/i);
	return size ? VEDYA_GHEE_PRICES.get(Number(size[1])) ?? null : null;
}
