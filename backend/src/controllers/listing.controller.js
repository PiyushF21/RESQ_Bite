const { randomUUID } = require('crypto');
const db = require('../config/db');

const { BULK_THRESHOLD, FOOD_PER_ITEM_KG } = require('../config/rules');
const { getCurrentPrice } = require('../services/pricing');
const realtime = require('../services/realtime');

const getActive = async (req, res) => {
    try {
        // Query values can arrive as arrays or objects, so force them to strings
        const [search, category, sort] = ['search', 'category', 'sort'].map(key => String(req.query[key] || ''));
        
        // Exclude bulk orders (quantity >= 10) from student view
        let query = `
            SELECT sl.*, r.business_name, r.address, r.latitude AS lat, r.longitude AS lng, 
                   r.cuisine_type, IF(r.total_reviews > 0, r.rating, NULL) AS restaurant_rating, r.phone AS restaurant_phone
            FROM surplus_listings sl 
            JOIN restaurants r ON sl.restaurant_id = r.id 
            WHERE sl.status='active' AND sl.quantity_available > 0 AND sl.quantity_available < ? AND sl.pickup_end_time > NOW()
        `;
        const params = [BULK_THRESHOLD];

        if (search) {
            query += ` AND (sl.item_name LIKE ? OR sl.description LIKE ? OR r.business_name LIKE ?)`;
            const searchTerm = `%${search}%`;
            params.push(searchTerm, searchTerm, searchTerm);
        }

        if (category && category !== 'all') {
            query += ` AND sl.category = ?`;
            params.push(category);
        }

        query += sort === 'newest' ? ' ORDER BY sl.created_at DESC' : ' ORDER BY sl.pickup_end_time ASC';

        const [results] = await db.query(query, params);
        
        const now = new Date();
        const listings = results.map(listing => ({ ...listing, current_price: getCurrentPrice(listing, now) }));

        // Sort on the live price, which only exists after the decay calculation
        if (sort === 'price_low') listings.sort((a, b) => a.current_price - b.current_price);
        else if (sort === 'price_high') listings.sort((a, b) => b.current_price - a.current_price);

        res.json(listings);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const getDonations = async (req, res) => {
    try {
        // Smart NGO Routing: Show expired items OR active bulk orders (quantity >= 10)
        const [listings] = await db.query(`
            SELECT sl.*, r.business_name, r.address, r.latitude AS lat, r.longitude AS lng,
                   r.cuisine_type, r.phone AS restaurant_phone
            FROM surplus_listings sl 
            JOIN restaurants r ON sl.restaurant_id = r.id 
            WHERE sl.status='active' AND sl.quantity_available > 0 AND (sl.pickup_end_time <= NOW() OR sl.quantity_available >= ?)
            ORDER BY sl.quantity_available DESC
        `, [BULK_THRESHOLD]);
        res.json(listings);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const create = async (req, res) => {
    try {
        const [restaurants] = await db.query('SELECT id FROM restaurants WHERE owner_id = ? ORDER BY created_at, id LIMIT 1', [req.user.id]);
        let restaurant_id;
        
        if (restaurants.length === 0) {
            restaurant_id = randomUUID();
            await db.query('INSERT INTO restaurants (id, owner_id, business_name) VALUES (?, ?, ?)', [restaurant_id, req.user.id, 'My Restaurant']);
        } else {
            restaurant_id = restaurants[0].id;
        }
        
        const id = randomUUID();
        const { item_name, description, category, quantity_available, base_price, min_price, original_price, pickup_end_time } = req.body;
        
        await db.query(
            'INSERT INTO surplus_listings (id, restaurant_id, item_name, description, category, quantity_available, base_price, min_price, original_price, pickup_end_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [id, restaurant_id, item_name, description, category, quantity_available, base_price, min_price, original_price, pickup_end_time]
        );
        
        realtime.listingsRefresh();
        res.status(201).json({ message: 'Listing created', id });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const deleteListing = async (req, res) => {
    try {
        const [restaurants] = await db.query('SELECT id FROM restaurants WHERE owner_id = ?', [req.user.id]);
        if (restaurants.length === 0) return res.status(403).json({ error: 'Forbidden' });
        
        const restaurant_ids = restaurants.map(r => r.id);
        const [result] = await db.query('UPDATE surplus_listings SET status=? WHERE id=? AND status="active" AND restaurant_id IN (?)', ['cancelled', req.params.id, restaurant_ids]);
        
        if (result.affectedRows === 0) return res.status(404).json({ error: 'Listing not found or unauthorized' });
        realtime.listingUpdated({ id: req.params.id, quantity_available: 0, status: 'cancelled' });
        res.json({ message: 'Listing deleted' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const getMerchantListings = async (req, res) => {
    try {
        const [restaurants] = await db.query('SELECT id FROM restaurants WHERE owner_id = ?', [req.user.id]);
        if (restaurants.length === 0) return res.json([]);
        
        const restaurant_ids = restaurants.map(r => r.id);
        const [listings] = await db.query(
            'SELECT * FROM surplus_listings WHERE restaurant_id IN (?) AND status IN ("active", "claimed", "donated") ORDER BY created_at DESC',
            [restaurant_ids]
        );
        res.json(listings);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const getMerchantStats = async (req, res) => {
    try {
        const [restaurants] = await db.query('SELECT id FROM restaurants WHERE owner_id = ?', [req.user.id]);
        if (restaurants.length === 0) return res.json({ total_recovered: 0, items_sold: 0, active_listings: 0, total_items_listed: 0, food_saved_kg: 0 });
        
        const restaurant_ids = restaurants.map(r => r.id);
        
        const [active] = await db.query('SELECT COUNT(*) as count FROM surplus_listings WHERE restaurant_id IN (?) AND status="active"', [restaurant_ids]);
        const [total] = await db.query('SELECT COUNT(*) as count FROM surplus_listings WHERE restaurant_id IN (?)', [restaurant_ids]);
        const [sold] = await db.query(`
            SELECT COALESCE(SUM(o.quantity), 0) as items_sold, COALESCE(SUM(o.total_price), 0) as total_recovered
            FROM orders o 
            JOIN surplus_listings sl ON o.listing_id = sl.id 
            WHERE sl.restaurant_id IN (?)
        `, [restaurant_ids]);
        
        res.json({
            total_recovered: parseFloat(sold[0].total_recovered),
            items_sold: Number(sold[0].items_sold),
            active_listings: active[0].count,
            total_items_listed: total[0].count,
            food_saved_kg: (sold[0].items_sold * FOOD_PER_ITEM_KG).toFixed(1)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { getActive, getDonations, create, deleteListing, getMerchantListings, getMerchantStats };
