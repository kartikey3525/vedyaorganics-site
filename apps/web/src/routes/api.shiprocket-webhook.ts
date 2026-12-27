import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';
import { acceptShiprocketWebhook } from '@/lib/shiprocket.server';

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	const payload = await readJsonBody<unknown>(request);
	try {
		if (!(await acceptShiprocketWebhook(request.headers, payload))) return apiError(401, 'Webhook authentication failed');
		return json({ received: true });
	} catch {
		return apiError(503, 'Webhook could not be processed');
	}
});
