const jwt = require('jsonwebtoken');
const { parse } = require('cookie');
const env = require('../config/env');

const COOKIE = 'resq_session';
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

// httpOnly: page scripts can't read it. sameSite: other sites can't send it.
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: env.production, path: '/' };

const startSession = (res, { id, role }) => {
    const token = jwt.sign({ id, role }, env.JWT_SECRET, { expiresIn: MAX_AGE_SECONDS });
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: MAX_AGE_SECONDS * 1000 });
};

const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

// Returns { id, role }, or null when the cookie is missing, expired or tampered with.
const readSession = (cookieHeader) => {
    try {
        const { id, role } = jwt.verify(parse(cookieHeader || '')[COOKIE], env.JWT_SECRET, { algorithms: ['HS256'] });
        return { id, role };
    } catch {
        return null;
    }
};

module.exports = { COOKIE, startSession, endSession, readSession };
