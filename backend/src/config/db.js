const mysql = require('mysql2/promise');
const env = require('./env');

// Without TLS, MySQL 8 sends a public key to encrypt the password. Someone on the network
// could swap that key, so only accept it on this machine or a private network.
const trustedNetwork = env.DB_PRIVATE_NETWORK || ['localhost', '127.0.0.1', '::1'].includes(env.DB_HOST);

// All times are stored in UTC, so prices and deadlines stay correct
// even when the API and the database run in different timezones.
const connectionOptions = {
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    timezone: 'Z',
    ...(env.DB_SSL ? { ssl: { rejectUnauthorized: true } } : { allowPublicKeyRetrieval: trustedNetwork })
};

const pool = mysql.createPool({ ...connectionOptions, database: env.DB_NAME, connectionLimit: 10 });
pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));

module.exports = pool;
module.exports.connectionOptions = connectionOptions;
