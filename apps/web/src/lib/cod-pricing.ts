export const COD_CHARGE_PAISE = 10000;

export function getCodAmounts(productTotalPaise: number) {
	const totalPaise = productTotalPaise + COD_CHARGE_PAISE;
	if (!Number.isSafeInteger(productTotalPaise) || productTotalPaise <= 0 || !Number.isSafeInteger(totalPaise)) {
		throw new RangeError('Invalid COD product total');
	}
	return { totalPaise, prepaidPaise: COD_CHARGE_PAISE, codDuePaise: productTotalPaise };
}
