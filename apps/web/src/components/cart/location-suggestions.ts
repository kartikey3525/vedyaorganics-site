export type LocationAddress = {
	address1: string;
	address2: string;
	city: string;
	state: string;
	postalCode: string;
};

export type LocationField = keyof LocationAddress;
export type GoogleAddressComponent = { long_name?: unknown; short_name?: unknown; types?: unknown };

const componentName = (components: GoogleAddressComponent[], type: string): string => {
	const component = components.find(item => Array.isArray(item.types) && item.types.includes(type));
	return typeof component?.long_name === 'string' ? component.long_name.trim() : '';
};

export const parseGoogleAddress = (components: GoogleAddressComponent[]): LocationAddress | null => {
	const country = components.find(item => Array.isArray(item.types) && item.types.includes('country'));
	if (country?.short_name !== 'IN') return null;

	const streetNumber = componentName(components, 'street_number');
	const route = componentName(components, 'route');
	const sublocality = componentName(components, 'sublocality_level_1')
		|| componentName(components, 'sublocality_level_2')
		|| componentName(components, 'neighborhood');
	const address1 = [streetNumber, route].filter(Boolean).join(' ').trim();
	const city = componentName(components, 'locality')
		|| componentName(components, 'postal_town')
		|| componentName(components, 'administrative_area_level_2');
	const state = componentName(components, 'administrative_area_level_1');
	const postalCode = componentName(components, 'postal_code');

	if (!address1 && !sublocality && !city && !state && !postalCode) return null;
	return { address1, address2: sublocality, city, state, postalCode: /^\d{6}$/.test(postalCode) ? postalCode : '' };
};

export const applyLocationSuggestion = <T extends LocationAddress>(
	current: T,
	suggestion: LocationAddress,
	editedFields: ReadonlySet<LocationField>,
): T => {
	const next = { ...current };
	for (const field of Object.keys(suggestion) as LocationField[]) {
		if (!editedFields.has(field) && suggestion[field]) next[field] = suggestion[field] as T[LocationField];
	}
	return next;
};
