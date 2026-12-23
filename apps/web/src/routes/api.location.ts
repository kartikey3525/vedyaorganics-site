import { apiError, json, readJsonBody, withApi } from '@/lib/api.server';
import { clientIdentifier, createRateLimiter } from '@/lib/rate-limit.server';
import { parseGoogleAddress, type GoogleAddressComponent } from '@/components/cart/location-suggestions';

type LocationInput = { latitude?: unknown; longitude?: unknown };
type GoogleReverseResponse = {
	status?: unknown;
	results?: Array<{ address_components?: GoogleAddressComponent[] }>;
};

const allowLocationLookup = createRateLimiter({ maxRequests: 10, windowSeconds: 600 });

export const action = withApi(async ({ request }) => {
	if (request.method !== 'POST') return apiError(405, 'Method not allowed');
	if (!(await allowLocationLookup(clientIdentifier(request)))) return apiError(429, 'Please wait before requesting another location suggestion.');

	const apiKey = process.env.GOOGLE_MAPS_GEOCODING_API_KEY;
	if (!apiKey) return json({ enabled: false });

	const input = await readJsonBody<LocationInput>(request);
	if (input.latitude === undefined && input.longitude === undefined) return json({ enabled: true });
	if (typeof input.latitude !== 'number' || !Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90
		|| typeof input.longitude !== 'number' || !Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
		return apiError(400, 'The device location could not be read. Please enter your address manually.');
	}

	try {
		const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
		url.searchParams.set('latlng', `${input.latitude.toFixed(5)},${input.longitude.toFixed(5)}`);
		url.searchParams.set('result_type', 'street_address|premise|route');
		url.searchParams.set('key', apiKey);
		const response = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json' } });
		if (!response.ok) return apiError(502, 'Address lookup is temporarily unavailable. Please enter your address manually.');

		const result = await response.json() as GoogleReverseResponse;
		if (result.status !== 'OK' || !Array.isArray(result.results)) {
			return apiError(404, 'We could not find an address near your location. Please enter it manually.');
		}

		const suggestion = result.results
			.map(item => parseGoogleAddress(Array.isArray(item.address_components) ? item.address_components : []))
			.find((address): address is NonNullable<typeof address> => address !== null);
		if (!suggestion) return apiError(404, 'We could not find an address near your location. Please enter it manually.');
		return json({ enabled: true, suggestion });
	} catch {
		return apiError(502, 'Address lookup is temporarily unavailable. Please enter your address manually.');
	}
});
