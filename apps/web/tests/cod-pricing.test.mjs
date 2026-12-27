import assert from 'node:assert/strict';
import test from 'node:test';
import { getCodAmounts } from '../src/lib/cod-pricing.ts';

test('COD adds the upfront charge and leaves the product value for delivery', () => {
	assert.deepEqual(getCodAmounts(81000), { totalPaise: 91000, prepaidPaise: 10000, codDuePaise: 81000 });
	assert.deepEqual(getCodAmounts(162000), { totalPaise: 172000, prepaidPaise: 10000, codDuePaise: 162000 });
});

test('COD rejects invalid product totals', () => {
	for (const amount of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER]) assert.throws(() => getCodAmounts(amount));
});
