import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';

type PincodeInput = { pincode?: unknown };
type IndiaPostOffice = {
	Name?: string;
	Block?: string;
	District?: string;
	State?: string;
	Circle?: string;
	Pincode?: string;
};

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');

	const input = await readJsonBody<PincodeInput>(request);
	const pincode = typeof input.pincode === 'string' ? input.pincode.trim() : '';
	if (!/^\d{6}$/.test(pincode)) return apiError(400, 'Enter a valid six-digit Indian PIN code.');

	try {
		const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
			signal: AbortSignal.timeout(5000),
			headers: { Accept: 'application/json' },
		});
		if (!response.ok) return apiError(502, 'PIN code lookup is temporarily unavailable. You can still enter your address manually.');

		const result: unknown = await response.json();
		if (!Array.isArray(result) || !result.length || typeof result[0] !== 'object' || !result[0]) {
			return apiError(502, 'PIN code lookup returned an unexpected response. You can still enter your address manually.');
		}
		const record = result[0] as { Status?: unknown; PostOffice?: unknown };
		if (record.Status !== 'Success' || !Array.isArray(record.PostOffice) || !record.PostOffice.length) {
			return apiError(404, 'We could not find that PIN code. Check it or enter your address manually.');
		}

		const offices = (record.PostOffice as IndiaPostOffice[]).flatMap(office => {
			if (typeof office.Name !== 'string' || typeof office.District !== 'string' || typeof office.State !== 'string') return [];
			return [{
				name: office.Name.slice(0, 120),
				district: office.District.slice(0, 120),
				state: office.State.slice(0, 120),
				block: typeof office.Block === 'string' ? office.Block.slice(0, 120) : '',
				pincode,
			}];
		});
		if (!offices.length) return apiError(404, 'We could not find that PIN code. Check it or enter your address manually.');

		return json({ offices });
	} catch {
		return apiError(502, 'PIN code lookup is temporarily unavailable. You can still enter your address manually.');
	}
});
