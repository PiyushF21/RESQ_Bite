const { randomUUID } = require('crypto');
const db = require('../config/db');
const { withTransaction } = require('../config/transaction');
const { saveNotification } = require('../services/notifications');
const realtime = require('../services/realtime');

const createReview = async (req, res) => {
    try {
        const { order_id, rating, comment } = req.body;

        const notification = await withTransaction(async (connection) => {
            // Only the customer can rate, and only after collecting the food
            const [[order]] = await connection.query(
                `SELECT sl.item_name, sl.restaurant_id, r.owner_id
                 FROM orders o
                 JOIN surplus_listings sl ON o.listing_id = sl.id
                 JOIN restaurants r ON sl.restaurant_id = r.id
                 WHERE o.id = ? AND o.user_id = ? AND o.status = 'collected'`,
                [order_id, req.user.id]
            );
            if (!order) return null;

            await connection.query(
                'INSERT INTO reviews (id, user_id, restaurant_id, order_id, rating, comment) VALUES (?, ?, ?, ?, ?, ?)',
                [randomUUID(), req.user.id, order.restaurant_id, order_id, rating, comment || null]
            );
            await connection.query(
                // MySQL applies these left to right, so the average uses the old total
                `UPDATE restaurants
                 SET rating = (rating * total_reviews + ?) / (total_reviews + 1), total_reviews = total_reviews + 1
                 WHERE id = ?`,
                [rating, order.restaurant_id]
            );
            return saveNotification(connection, order.owner_id, 'system', '⭐ New rating', `"${order.item_name}" was rated ${rating} out of 5.`);
        });

        if (!notification) return res.status(404).json({ error: 'You can rate an order once you have collected it' });
        realtime.notification(notification);
        res.status(201).json({ message: 'Review submitted' });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You have already rated this order' });
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const getRestaurantReviews = async (req, res) => {
    try {
        const [reviews] = await db.query(
            `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name
             FROM reviews r
             JOIN users u ON r.user_id = u.id
             WHERE r.restaurant_id = ?
             ORDER BY r.created_at DESC
             LIMIT 20`,
            [req.params.restaurant_id]
        );
        res.json(reviews);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { createReview, getRestaurantReviews };
