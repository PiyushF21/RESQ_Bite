const mysql = require('mysql2/promise');
const env = require('./env');

// All times are stored in UTC, so prices and deadlines stay correct
// even when the API and the database run in different timezones.
const connectionOptions = {
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    timezone: 'Z',
    ...(env.DB_SSL && { ssl: { rejectUnauthorized: true } })
};

const pool = mysql.createPool({ ...connectionOptions, database: env.DB_NAME, connectionLimit: 10 });
pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));

module.exports = pool;
module.exports.connectionOptions = connectionOptions;
