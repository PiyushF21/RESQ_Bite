const express = require('express');
const db = require('../config/db');
const env = require('../config/env');
const realtime = require('../services/realtime');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();

if (!env.production) {
    router.post('/fast-forward', verifyToken, requireRole('ngo'), async (req, res) => {
        try {
            await db.query('UPDATE surplus_listings SET pickup_end_time = DATE_SUB(NOW(), INTERVAL 10 HOUR) WHERE status="active"');
            realtime.listingsRefresh();
            res.json({ message: 'Fast forwarded time by 10 hours for active listings' });
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Internal server error' });
        }
    });
}

module.exports = router;
