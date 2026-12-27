/** INR paise. These site prices are authoritative for storefront and Razorpay checkout. */
const VEDYA_GHEE_PRICES = new Map<number, number>([
	[250, 81_000],
	[500, 157_900],
]);

export function isLocalhost(hostname: string): boolean {
	return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname.toLowerCase());
}

export function isLocalDevelopmentUrl(url: string): boolean {
	return import.meta.env?.DEV === true && isLocalhost(new URL(url).hostname);
}

export function isLocalTestJar(title: string): boolean {
	return /^A2 Cow Ghee\s*[—–-]\s*250\s*ml$/i.test(title.trim());
}

const localPriceInBrowser = import.meta.env?.DEV === true
	&& (typeof window === 'undefined' || isLocalhost(window.location.hostname));

/** Return a site price for the requested ghee jar size, or null for other products. */
export function getVedyaGheePriceInPaise(
	productTitle: string,
	variantTitle = '',
	currency = 'INR',
	localTestPrice = localPriceInBrowser,
): number | null {
	if (currency.toUpperCase() !== 'INR' || !/ghee/i.test(productTitle)) return null;
	if (localTestPrice && isLocalTestJar(productTitle)) return 500;

	const details = `${productTitle} ${variantTitle}`;
	const size = details.match(/(?:^|\D)(250|500)\s*ml\b/i);
	return size ? VEDYA_GHEE_PRICES.get(Number(size[1])) ?? null : null;
}
