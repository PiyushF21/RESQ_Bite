// Runs against a real MySQL server, in its own database that is recreated each time.
process.env.DB_NAME = 'resq_bite_test';
process.env.JWT_SECRET = 'test-only-secret';
process.env.NODE_ENV = 'test';
require('dotenv').config();

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const app = require('../src/app');
const db = require('../src/config/db');

const student = { id: 'u2', role: 'student' };
const ngo = { id: 'u3', role: 'ngo' };
const merchant = { id: 'u1', role: 'merchant' }; // owns restaurant r1
const otherMerchant = { id: 'u4', role: 'merchant' };

let server;
const api = async (method, url, user, body) => {
    const headers = { 'Content-Type': 'application/json' };
    if (user) headers.Authorization = `Bearer ${jwt.sign(user, process.env.JWT_SECRET)}`;
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { method, headers, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
};

const addListing = async (id, { qty = 5, status = 'active', startedMinutesAgo = 0, endsInMinutes = 60 } = {}) => {
    await db.query(
        `INSERT INTO surplus_listings (id, restaurant_id, item_name, description, quantity_available, base_price, min_price, original_price, status, created_at, pickup_end_time)
         VALUES (?, 'r1', 'Test Thali', 'Test', ?, 100, 50, 200, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE), DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
        [id, qty, status, startedMinutesAgo, endsInMinutes]
    );
    return id;
};

const formData = (overrides = {}) => ({
    item_name: 'Gulab Jamun', description: 'Fresh', category: 'dessert', quantity_available: '5',
    original_price: '300', base_price: '100', min_price: '50',
    pickup_end_time: new Date(Date.now() + 3600e3).toISOString(), ...overrides
});

test.before(async () => {
    const schema = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8')
        .replace(/^CREATE DATABASE.*$/m, '').replace(/^USE .*$/m, '');
    const setup = await mysql.createConnection({
        host: process.env.DB_HOST, port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER, password: process.env.DB_PASSWORD, multipleStatements: true
    });
    await setup.query('DROP DATABASE IF EXISTS resq_bite_test; CREATE DATABASE resq_bite_test; USE resq_bite_test;');
    await setup.query(schema);
    await setup.end();
    server = app.listen(0);
});

test.after(async () => {
    server?.close();
    await db.end();
});

test('40 simultaneous claims for the last item: exactly one succeeds', async () => {
    const listing_id = await addListing('race', { qty: 1 });
    const results = await Promise.all(Array.from({ length: 40 }, () => api('POST', '/orders/claim', student, { listing_id })));
    assert.equal(results.filter(r => r.status === 200).length, 1);
    assert.equal(results.filter(r => r.status === 409).length, 39);
    const [[row]] = await db.query('SELECT quantity_available, status FROM surplus_listings WHERE id = ?', [listing_id]);
    assert.deepEqual({ ...row }, { quantity_available: 0, status: 'claimed' });
    const [[orders]] = await db.query('SELECT COUNT(*) AS n FROM orders WHERE listing_id = ?', [listing_id]);
    assert.equal(orders.n, 1);
});

test('student is charged the decayed price that was shown', async () => {
    const listing_id = await addListing('price', { startedMinutesAgo: 60, endsInMinutes: 60 });
    const shown = (await api('GET', '/listings/active', student)).body.find(l => l.id === listing_id).current_price;
    const claim = await api('POST', '/orders/claim', student, { listing_id });
    const [[order]] = await db.query('SELECT total_price FROM orders WHERE id = ?', [claim.body.order_id]);
    assert.ok(Math.abs(shown - 75) < 0.1, `shown ${shown}`);
    assert.ok(Math.abs(Number(order.total_price) - shown) < 0.1, `charged ${order.total_price}, shown ${shown}`);
});

test('students cannot claim cancelled, expired or bulk listings', async () => {
    for (const listing_id of [
        await addListing('cancelled', { status: 'cancelled' }),
        await addListing('expired', { startedMinutesAgo: 60, endsInMinutes: -1 }),
        await addListing('bulk', { qty: 10 })
    ]) {
        assert.equal((await api('POST', '/orders/claim', student, { listing_id })).status, 409, listing_id);
    }
});

test('NGOs can claim bulk and expired listings, but not small active ones', async () => {
    const small = await addListing('ngo-small', { qty: 9 });
    const bulk = await addListing('ngo-bulk', { qty: 10 });
    const expired = await addListing('ngo-expired', { qty: 2, startedMinutesAgo: 60, endsInMinutes: -1 });
    assert.equal((await api('POST', '/orders/donations/claim', ngo, { listing_id: small })).status, 409);
    assert.equal((await api('POST', '/orders/donations/claim', ngo, { listing_id: bulk })).body.qtyClaimed, 10);
    assert.equal((await api('POST', '/orders/donations/claim', ngo, { listing_id: expired })).body.qtyClaimed, 2);
});

test('roles are enforced', async () => {
    assert.equal((await api('GET', '/listings/donations', student)).status, 403);
    assert.equal((await api('POST', '/orders/claim', ngo, { listing_id: 's1' })).status, 403);
    assert.equal((await api('POST', '/listings', student, formData())).status, 403);
    assert.equal((await api('POST', '/demo/fast-forward')).status, 401);
    assert.equal((await api('GET', '/orders/history')).status, 401);
});

test('merchant can publish using the values an HTML form sends', async () => {
    const created = await api('POST', '/listings', merchant, formData());
    assert.equal(created.status, 201);
    const [[row]] = await db.query('SELECT category, original_price FROM surplus_listings WHERE id = ?', [created.body.id]);
    assert.deepEqual({ ...row }, { category: 'dessert', original_price: '300.00' });
});

test('invalid listings and claims are rejected with a readable error', async () => {
    for (const bad of [{ min_price: '150' }, { base_price: '400' }, { quantity_available: '0' }, { pickup_end_time: '2020-01-01' }]) {
        const res = await api('POST', '/listings', merchant, formData(bad));
        assert.equal(res.status, 400);
        assert.equal(typeof res.body.error, 'string');
    }
    assert.equal((await api('POST', '/orders/claim', student, { listing_id: { id: 1 } })).status, 400);
});

test('a pickup code works once, and only for the right restaurant', async () => {
    const listing_id = await addListing('pickup');
    const { pickupCode, order_id } = (await api('POST', '/orders/claim', student, { listing_id })).body;
    const verify = (user) => api('POST', '/orders/verify-pickup', user, { pickup_code: pickupCode.toLowerCase() });
    assert.equal((await verify(otherMerchant)).status, 404);
    assert.equal((await verify(merchant)).status, 200);
    assert.equal((await verify(merchant)).status, 404);
    const order = (await api('GET', '/orders/merchant', merchant)).body.find(o => o.id === order_id);
    assert.equal(order.status, 'collected');
    assert.equal(order.pickup_code, undefined);
});

test('donations count as meals but not as merchant revenue', async () => {
    const before = (await api('GET', '/listings/merchant/stats', merchant)).body;
    const listing_id = await addListing('stats', { qty: 20 });
    await api('POST', '/orders/donations/claim', ngo, { listing_id });
    const after = (await api('GET', '/listings/merchant/stats', merchant)).body;
    assert.equal(after.items_sold - before.items_sold, 20);
    assert.equal(after.total_recovered, before.total_recovered);
});

test('streak grows on consecutive days and resets after a gap', async () => {
    const listing_id = await addListing('streak');
    const streakAfterGap = async (days) => {
        await db.query('UPDATE user_stats SET streak_days = 4, last_rescue_date = DATE_SUB(CURDATE(), INTERVAL ? DAY) WHERE user_id = ?', [days, student.id]);
        await api('POST', '/orders/claim', student, { listing_id });
        return (await api('GET', '/stats', student)).body.streak_days;
    };
    assert.equal(await streakAfterGap(1), 5);
    assert.equal(await streakAfterGap(0), 4);
    assert.equal(await streakAfterGap(3), 1);
});
