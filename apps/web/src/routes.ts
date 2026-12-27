import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
	index('routes/home.tsx'),
 route('shop', 'routes/shop.tsx'),
 route('product/:handle', 'routes/product.$handle.tsx'),
 route('cart', 'routes/cart.tsx'),
 route('checkout/success', 'routes/checkout.success.tsx'),
 route('checkout/cancelled', 'routes/checkout.cancelled.tsx'),
	route('track-order', 'routes/track-order.tsx'),
 route('policies', 'routes/policies.tsx'),
 route('llms.txt', 'routes/llms.txt.ts'),
 
	route('sitemap.xml', 'routes/sitemap.xml.ts'),
	route('robots.txt', 'routes/robots.txt.ts'),
	route('api/health', 'routes/api.health.ts'),
	route('api/pincode', 'routes/api.pincode.ts'),
	route('api/location', 'routes/api.location.ts'),
	route('api/create-order', 'routes/api.create-order.ts'),
	route('api/verify-payment', 'routes/api.verify-payment.ts'),
	route('api/hooks/payment-events', 'routes/api.razorpay-webhook.ts'),
	route('api/hooks/parcel-events', 'routes/api.shiprocket-webhook.ts'),
	route('api/jobs/shiprocket-retry', 'routes/api.shiprocket-retry.ts'),
	route('api/track-order', 'routes/api.track-order.ts'),
	route('api/*', 'routes/api.$.ts'),
] satisfies RouteConfig;
