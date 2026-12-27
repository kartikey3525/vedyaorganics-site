import { timingSafeEqual } from 'node:crypto';
import { apiError, json, withApi } from '@/lib/api.server';
import { orderDatabaseEnabled } from '@/lib/database.server';
import { processShiprocketRetryBatch, shiprocketConfigured } from '@/lib/shiprocket.server';

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	const expected = process.env.SHIPROCKET_RETRY_SECRET;
	const authorization = request.headers.get('authorization') ?? '';
	const received = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
	if (!expected || !received) return apiError(401, 'Worker authentication failed');
	const expectedBuffer = Buffer.from(expected);
	const receivedBuffer = Buffer.from(received);
	if (expectedBuffer.length !== receivedBuffer.length || !timingSafeEqual(expectedBuffer, receivedBuffer)) {
		return apiError(401, 'Worker authentication failed');
	}
	if (!orderDatabaseEnabled()) return apiError(503, 'Order database is not enabled.');
	if (!shiprocketConfigured()) return apiError(503, 'Shiprocket is not configured.');
	return json(await processShiprocketRetryBatch(5));
});
