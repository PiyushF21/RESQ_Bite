const { randomUUID, randomInt } = require('crypto');
const db = require('../config/db');
const { withTransaction } = require('../config/transaction');
const { BULK_THRESHOLD, CO2_PER_ITEM_KG } = require('../config/rules');
const { getCurrentPrice } = require('../services/pricing');

// No 0/O or 1/I, so codes are easy to read aloud at the counter.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const generatePickupCode = () =>
    Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

const recordRescue = async (connection, userId, { items, moneySaved, co2Saved }) => {
    const [[stats]] = await connection.query(
        'SELECT streak_days, DATEDIFF(CURDATE(), last_rescue_date) AS days_since FROM user_stats WHERE user_id = ? FOR UPDATE',
        [userId]
    );
    let streak = 1;
    if (stats?.days_since === 1) streak = stats.streak_days + 1;
    else if (stats?.days_since === 0) streak = Math.max(stats.streak_days, 1);

    await connection.query(
        `INSERT INTO user_stats (user_id, items_rescued, total_money_saved, total_co2_saved_kg, streak_days, last_rescue_date)
         VALUES (?, ?, ?, ?, ?, CURDATE())
         ON DUPLICATE KEY UPDATE
         items_rescued = items_rescued + ?,
         total_money_saved = total_money_saved + ?,
         total_co2_saved_kg = total_co2_saved_kg + ?,
         streak_days = ?,
         last_rescue_date = CURDATE()`,
        [userId, items, moneySaved, co2Saved, streak, items, moneySaved, co2Saved, streak]
    );
};

const claimItem = async (req, res) => {
    try {
        const result = await withTransaction(async (connection) => {
            // FOR UPDATE locks the row, so simultaneous claims are handled one at a time.
            const [[listing]] = await connection.query(
                `SELECT * FROM surplus_listings
                 WHERE id = ? AND status = 'active' AND pickup_end_time > NOW()
                   AND quantity_available > 0 AND quantity_available < ?
                 FOR UPDATE`,
                [req.body.listing_id, BULK_THRESHOLD]
            );
            if (!listing) return null;

            const price = getCurrentPrice(listing);
            const moneySaved = Math.max(0, Math.round((listing.original_price - price) * 100) / 100);
            const co2Saved = CO2_PER_ITEM_KG;
            const pickupCode = generatePickupCode();
            const order_id = randomUUID();
            const remaining = listing.quantity_available - 1;

            await connection.query(
                'UPDATE surplus_listings SET quantity_available = ?, status = ? WHERE id = ?',
                [remaining, remaining === 0 ? 'claimed' : 'active', listing.id]
            );
            await connection.query(
                'INSERT INTO orders (id, user_id, listing_id, quantity, total_price, pickup_code) VALUES (?, ?, ?, 1, ?, ?)',
                [order_id, req.user.id, listing.id, price, pickupCode]
            );
            await recordRescue(connection, req.user.id, { items: 1, moneySaved, co2Saved });
            await connection.query(
                'INSERT INTO notifications (id, user_id, title, message, type) VALUES (?, ?, ?, ?, ?)',
                [randomUUID(), req.user.id, '🎉 Food Rescued!', `You claimed "${listing.item_name}" for ₹${price.toFixed(2)}. Pickup code: ${pickupCode}`, 'order']
            );
            return { message: 'Item claimed successfully', price, moneySaved, co2Saved, pickupCode, order_id };
        });

        if (!result) return res.status(409).json({ error: 'Item not available' });
        res.json(result);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const claimDonation = async (req, res) => {
    try {
        const result = await withTransaction(async (connection) => {
            const [[listing]] = await connection.query(
                `SELECT * FROM surplus_listings
                 WHERE id = ? AND status = 'active' AND quantity_available > 0
                   AND (pickup_end_time <= NOW() OR quantity_available >= ?)
                 FOR UPDATE`,
                [req.body.listing_id, BULK_THRESHOLD]
            );
            if (!listing) return null;

            const qtyClaimed = listing.quantity_available;
            const co2Saved = CO2_PER_ITEM_KG * qtyClaimed;
            const pickupCode = generatePickupCode();
            const order_id = randomUUID();

            await connection.query('UPDATE surplus_listings SET quantity_available = 0, status = "donated" WHERE id = ?', [listing.id]);
            await connection.query(
                'INSERT INTO orders (id, user_id, listing_id, quantity, total_price, status, pickup_code) VALUES (?, ?, ?, ?, 0, "donated", ?)',
                [order_id, req.user.id, listing.id, qtyClaimed, pickupCode]
            );
            await recordRescue(connection, req.user.id, { items: qtyClaimed, moneySaved: 0, co2Saved });
            await connection.query(
                'INSERT INTO notifications (id, user_id, title, message, type) VALUES (?, ?, ?, ?, ?)',
                [randomUUID(), req.user.id, '💚 Donation Claimed!', `You claimed ${qtyClaimed}x "${listing.item_name}" for community distribution. Pickup code: ${pickupCode}`, 'donation']
            );
            return { message: 'Donation claimed successfully', qtyClaimed, co2Saved, pickupCode, order_id };
        });

        if (!result) return res.status(409).json({ error: 'Donation not available' });
        res.json(result);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// The pickup code is deliberately left out: the customer has to present it.
const getMerchantOrders = async (req, res) => {
    try {
        const [orders] = await db.query(
            `SELECT o.id, o.quantity, o.total_price, o.status, o.created_at,
                    sl.item_name, u.full_name AS customer_name, u.role AS customer_role
             FROM orders o
             JOIN surplus_listings sl ON o.listing_id = sl.id
             JOIN restaurants r ON sl.restaurant_id = r.id
             JOIN users u ON o.user_id = u.id
             WHERE r.owner_id = ?
             ORDER BY o.status = 'collected', o.created_at DESC
             LIMIT 50`,
            [req.user.id]
        );
        res.json(orders);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const verifyPickup = async (req, res) => {
    try {
        const order = await withTransaction(async (connection) => {
            const [[match]] = await connection.query(
                `SELECT o.id, o.quantity, o.total_price, sl.item_name, u.full_name AS customer_name
                 FROM orders o
                 JOIN surplus_listings sl ON o.listing_id = sl.id
                 JOIN restaurants r ON sl.restaurant_id = r.id
                 JOIN users u ON o.user_id = u.id
                 WHERE r.owner_id = ? AND o.pickup_code = ? AND o.status IN ('pending', 'donated')
                 LIMIT 1
                 FOR UPDATE OF o`,
                [req.user.id, req.body.pickup_code]
            );
            if (!match) return null;
            await connection.query('UPDATE orders SET status = "collected" WHERE id = ?', [match.id]);
            return match;
        });

        if (!order) return res.status(404).json({ error: 'No order is waiting with this code' });
        res.json({ message: 'Pickup confirmed', order });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const getOrderHistory = async (req, res) => {
    try {
        const [orders] = await db.query(`
            SELECT o.*, sl.item_name, sl.description, sl.category, sl.base_price, sl.original_price, sl.image_url,
                   r.business_name, r.address, r.id AS restaurant_id,
                   rev.rating AS user_rating, rev.comment AS user_review
            FROM orders o
            JOIN surplus_listings sl ON o.listing_id = sl.id
            JOIN restaurants r ON sl.restaurant_id = r.id
            LEFT JOIN reviews rev ON rev.order_id = o.id AND rev.user_id = o.user_id
            WHERE o.user_id = ?
            ORDER BY o.created_at DESC
            LIMIT 50
        `, [req.user.id]);
        res.json(orders);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { claimItem, claimDonation, getOrderHistory, getMerchantOrders, verifyPickup };
