export type AddressSuggestion = { city: string; state: string };
export type PincodeArea = { district: string; state: string };
export type AddressField = import('./location-suggestions').LocationField;

/** Apply a PIN result only to fields the customer has not edited in this checkout. */
export const applyPincodeSuggestion = <T extends AddressSuggestion>(
	current: T,
	area: PincodeArea,
	editedFields: ReadonlySet<AddressField>,
): T => ({
	...current,
	city: !editedFields.has('city') ? area.district : current.city,
	state: !editedFields.has('state') ? area.state : current.state,
});
