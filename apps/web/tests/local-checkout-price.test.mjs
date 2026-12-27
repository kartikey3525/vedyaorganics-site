import assert from 'node:assert/strict';
import test from 'node:test';
import { getVedyaGheePriceInPaise, isLocalhost, isLocalTestJar } from '../src/data/site-pricing.ts';

test('only the local test jar receives the five rupee price', () => {
	const jar = 'A2 Cow Ghee \u2014 250 ml';
	assert.equal(isLocalTestJar(jar), true);
	assert.equal(getVedyaGheePriceInPaise(jar, '', 'INR', true), 500);
	assert.equal(getVedyaGheePriceInPaise(jar, '', 'INR', false), 81000);
	assert.equal(getVedyaGheePriceInPaise('A2 Cow Ghee \u2014 500 ml', '', 'INR', true), 157900);
	assert.equal(getVedyaGheePriceInPaise(jar, '', 'USD', true), null);
});

test('local development hosts are limited to loopback', () => {
	assert.equal(isLocalhost('localhost'), true);
	assert.equal(isLocalhost('127.0.0.1'), true);
	assert.equal(isLocalhost('vedyaorganics.com'), false);
});
