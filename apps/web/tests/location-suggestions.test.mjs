import assert from 'node:assert/strict';
import test from 'node:test';
import { applyLocationSuggestion, parseGoogleAddress } from '../src/components/cart/location-suggestions.ts';

const component = (type, longName, shortName = longName) => ({ types: [type], long_name: longName, short_name: shortName });
const components = [
	component('country', 'India', 'IN'),
	component('street_number', '14'),
	component('route', 'MG Road'),
	component('sublocality_level_1', 'Shivaji Nagar'),
	component('locality', 'Pune'),
	component('administrative_area_level_1', 'Maharashtra'),
	component('postal_code', '411005'),
];

test('parses Indian location results into editable checkout address fields', () => {
	assert.deepEqual(parseGoogleAddress(components), {
		address1: '14 MG Road',
		address2: 'Shivaji Nagar',
		city: 'Pune',
		state: 'Maharashtra',
		postalCode: '411005',
	});
});

test('rejects reverse geocode results outside India', () => {
	assert.equal(parseGoogleAddress(components.map(item => item.types.includes('country') ? { ...item, short_name: 'US' } : item)), null);
});

test('preserves every checkout field edited before location lookup completes', () => {
	const current = { address1: 'Customer street', address2: '', city: 'Customer city', state: '', postalCode: '400001' };
	const suggestion = parseGoogleAddress(components);
	assert.ok(suggestion);
	assert.deepEqual(applyLocationSuggestion(current, suggestion, new Set(['address1', 'city', 'postalCode'])), {
		address1: 'Customer street',
		address2: 'Shivaji Nagar',
		city: 'Customer city',
		state: 'Maharashtra',
		postalCode: '400001',
	});
});

test('does not fill invalid or missing postal codes', () => {
	const parsed = parseGoogleAddress(components.map(item => item.types.includes('postal_code') ? { ...item, long_name: '41100' } : item));
	assert.equal(parsed?.postalCode, '');
});
