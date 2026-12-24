// Usage: node scripts/db.js setup|seed|reset
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const { connectionOptions } = require('../src/config/db');

const readSql = (name) => fs.readFileSync(path.join(__dirname, '../db', name), 'utf8');

const connect = async () => {
    const options = { ...connectionOptions, multipleStatements: true };
    let connection;
    try {
        connection = await mysql.createConnection({ ...options, database: env.DB_NAME });
    } catch (error) {
        if (error.code !== 'ER_BAD_DB_ERROR') throw error;
        connection = await mysql.createConnection(options);
        await connection.query(`CREATE DATABASE \`${env.DB_NAME}\`; USE \`${env.DB_NAME}\``);
    }
    await connection.query("SET time_zone = '+00:00'");
    return connection;
};

// Creates missing tables. Never changes or deletes existing data.
const setup = (connection) => connection.query(readSql('schema.sql'));

// Adds sample data, but only to an empty database.
const seed = async (connection) => {
    const [[{ total }]] = await connection.query('SELECT COUNT(*) AS total FROM users');
    if (total > 0) return false;
    await connection.query(readSql('seed.sql'));
    return true;
};

// Deletes everything and starts again with fresh sample data.
const reset = async (connection) => {
    if (env.production) throw new Error('reset is disabled in production');
    await connection.query('DROP TABLE IF EXISTS reviews, notifications, orders, user_stats, surplus_listings, restaurants, users');
    await setup(connection);
    await seed(connection);
};

const commands = {
    setup: async (connection) => { await setup(connection); return 'Tables are ready'; },
    seed: async (connection) => (await seed(connection)) ? 'Sample data added' : 'Skipped: the database already has users',
    reset: async (connection) => { await reset(connection); return 'Database reset with fresh sample data'; }
};

const main = async () => {
    const command = commands[process.argv[2]];
    if (!command) throw new Error('Usage: node scripts/db.js setup|seed|reset');
    const connection = await connect();
    try {
        console.log(await command(connection));
    } finally {
        await connection.end();
    }
};

if (require.main === module) {
    main().then(() => process.exit(0), (error) => {
        console.error(error.message);
        process.exit(1);
    });
}

module.exports = { connect, setup, seed, reset };
