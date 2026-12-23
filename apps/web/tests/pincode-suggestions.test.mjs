import assert from 'node:assert/strict';
import test from 'node:test';
import { applyPincodeSuggestion } from '../src/components/cart/pincode-suggestions.ts';

const current = { city: '', state: '', address1: '12 Main Road' };
const area = { district: 'Pune', state: 'Maharashtra' };

test('fills district and state from the PIN result for an untouched guest form', () => {
	assert.deepEqual(applyPincodeSuggestion(current, area, new Set()), {
		...current, city: area.district, state: area.state,
	});
});

test('preserves fields edited by the customer while filling untouched fields', () => {
	const edited = { ...current, city: 'My City', state: 'My State' };
	assert.deepEqual(applyPincodeSuggestion(edited, area, new Set(['city', 'state'])), edited);
});

test('does not depend on or select any post office', () => {
	assert.deepEqual(applyPincodeSuggestion(current, area, new Set()), {
		...current, city: area.district, state: area.state,
	});
});
