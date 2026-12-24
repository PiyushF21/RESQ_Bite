const { randomUUID } = require('crypto');

// Saves a notification in the caller's transaction and returns it, ready to send after commit.
const saveNotification = async (connection, user_id, type, title, message) => {
    const item = { id: randomUUID(), user_id, type, title, message, is_read: 0, created_at: new Date() };
    await connection.query(
        'INSERT INTO notifications (id, user_id, type, title, message) VALUES (?, ?, ?, ?, ?)',
        [item.id, user_id, type, title, message]
    );
    return item;
};

module.exports = { saveNotification };
