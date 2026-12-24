const db = require('../config/db');
const realtime = require('./realtime');

// Sample listing id -> starting quantity (see db/seed.sql)
const SAMPLE_LISTINGS = {
    s1: 8, s2: 5, s3: 6, s4: 4, s5: 10, s6: 12, s7: 15,
    s8: 3, s9: 6, s10: 8, s11: 20, s12: 25, s13: 10, s14: 15
};

// Puts finished sample listings back on sale, so a public demo is never empty.
const refreshDemoListings = async () => {
    let refreshed = 0;
    for (const [index, [id, quantity]] of Object.entries(SAMPLE_LISTINGS).entries()) {
        const [result] = await db.query(
            `UPDATE surplus_listings
             SET status = 'active', quantity_available = ?, created_at = NOW(), pickup_end_time = DATE_ADD(NOW(), INTERVAL ? HOUR)
             WHERE id = ? AND (status <> 'active' OR pickup_end_time < DATE_SUB(NOW(), INTERVAL 1 HOUR))`,
            [quantity, 2 + (index % 5), id]
        );
        refreshed += result.affectedRows;
    }
    if (refreshed > 0) realtime.listingsRefresh();
    return refreshed;
};

const startDemoRefresh = () => {
    const run = () => refreshDemoListings().catch((error) => console.error('Demo refresh failed:', error.message));
    run();
    return setInterval(run, 10 * 60 * 1000);
};

module.exports = { refreshDemoListings, startDemoRefresh };
