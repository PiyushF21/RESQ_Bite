const { randomUUID } = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { withTransaction } = require('../config/transaction');
const { startSession, endSession, readSession } = require('../services/session');

const publicUser = ({ id, full_name, email, role }) => ({ id, full_name, email, role });

const register = async (req, res) => {
    try {
        const { full_name, email, password, role, phone, latitude, longitude } = req.body;
        const user = { id: randomUUID(), full_name, email, role };
        const password_hash = await bcrypt.hash(password, 10);

        await withTransaction(async (connection) => {
            await connection.query(
                'INSERT INTO users (id, full_name, email, password_hash, role, phone) VALUES (?, ?, ?, ?, ?, ?)',
                [user.id, full_name, email, password_hash, role, phone]
            );
            if (role === 'merchant') {
                await connection.query(
                    'INSERT INTO restaurants (id, owner_id, business_name, latitude, longitude) VALUES (?, ?, ?, ?, ?)',
                    [randomUUID(), user.id, `${full_name} Restaurant`, latitude ?? null, longitude ?? null]
                );
            } else {
                await connection.query('INSERT INTO user_stats (user_id) VALUES (?)', [user.id]);
            }
        });

        startSession(res, user);
        res.status(201).json({ user });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Email in use' });
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const [[user]] = await db.query('SELECT * FROM users WHERE email = ?', [email]);

        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        startSession(res, user);
        res.json({ user: publicUser(user) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const logout = (req, res) => {
    endSession(res);
    res.json({ message: 'Logged out' });
};

// Lets the web app find out who is logged in, since it can't read the cookie itself.
const me = async (req, res) => {
    try {
        const session = readSession(req.headers.cookie);
        if (!session) return res.json({ user: null });
        const [[user]] = await db.query('SELECT id, full_name, email, role FROM users WHERE id = ?', [session.id]);
        res.json({ user: user || null });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = { register, login, logout, me };
