const test = require('node:test');
const assert = require('node:assert/strict');
const { getCurrentPrice } = require('../src/services/pricing');

const listing = {
    base_price: '120.00',
    min_price: '60.00',
    created_at: '2026-01-01T12:00:00Z',
    pickup_end_time: '2026-01-01T16:00:00Z'
};
const priceAt = (time) => getCurrentPrice(listing, new Date(`2026-01-01T${time}Z`));

test('price falls linearly from base to minimum', () => {
    assert.equal(priceAt('12:00:00'), 120);
    assert.equal(priceAt('14:00:00'), 90);
    assert.equal(priceAt('16:00:00'), 60);
});

test('price never leaves the base-minimum range', () => {
    assert.equal(priceAt('11:00:00'), 120);
    assert.equal(priceAt('20:00:00'), 60);
});

test('price is rounded to whole paise', () => {
    assert.equal(priceAt('12:00:07'), 119.97);
});
