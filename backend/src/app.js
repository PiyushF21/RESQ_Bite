const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const env = require('./config/env');
const db = require('./config/db');

const app = express();

// Hosting platforms put one proxy in front of the app; this gives rate limiting the real client IP.
if (env.production) app.set('trust proxy', 1);

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            scriptSrc: ["'self'", 'https://maps.googleapis.com', 'https://maps.gstatic.com'],
            connectSrc: ["'self'", 'https://maps.googleapis.com', 'https://maps.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'https:'],
            workerSrc: ["'self'", 'blob:']
        }
    }
}));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', async (req, res) => {
    try {
        await db.query('SELECT 1');
        res.json({ status: 'ok' });
    } catch {
        res.status(503).json({ status: 'database unavailable' });
    }
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/listings', require('./routes/listing.routes'));
app.use('/api/orders', require('./routes/order.routes'));
app.use('/api/stats', require('./routes/stats.routes'));
app.use('/api/demo', require('./routes/demo.routes'));
app.use('/api/reviews', require('./routes/review.routes'));
app.use('/api/notifications', require('./routes/notification.routes'));
app.use('/api/restaurants', require('./routes/restaurant.routes'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// In production the API also serves the built web app, so both share one origin.
if (env.production) {
    const webDir = path.join(__dirname, '../../resq-bite/dist');
    app.use('/assets', express.static(path.join(webDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(webDir));
    app.get('*', (req, res) => res.sendFile(path.join(webDir, 'index.html')));
}

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Bad request' });
});

module.exports = app;
