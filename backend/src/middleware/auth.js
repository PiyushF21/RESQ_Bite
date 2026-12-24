const { readSession } = require('../services/session');

const verifyToken = (req, res, next) => {
    req.user = readSession(req.headers.cookie);
    if (!req.user) return res.status(401).json({ error: 'Please log in' });
    next();
};

const requireRole = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user?.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
};

module.exports = { verifyToken, requireRole };
