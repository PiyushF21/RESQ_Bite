const { Server } = require('socket.io');
const { readSession } = require('./session');

// Events only tell clients that something changed. Always send them after the
// transaction commits, so nobody is told about a claim that was rolled back.
let io = null;

const start = (httpServer) => {
    io = new Server(httpServer, { serveClient: false });
    io.use((socket, next) => {
        socket.data.user = readSession(socket.handshake.headers.cookie);
        next(socket.data.user ? undefined : new Error('Please log in'));
    });
    io.on('connection', (socket) => {
        const { id, role } = socket.data.user;
        socket.join([`user:${id}`, `role:${role}`]);
    });
    return io;
};

const buyers = ['role:student', 'role:ngo'];

const listingUpdated = ({ id, quantity_available, status }) =>
    io?.to(buyers).emit('listing:updated', { id, quantity_available, status });

const listingsRefresh = () => io?.to(buyers).emit('listings:refresh');

const ordersRefresh = (userId) => io?.to(`user:${userId}`).emit('orders:refresh');

const notification = (item) => io?.to(`user:${item.user_id}`).emit('notification', item);

module.exports = { start, listingUpdated, listingsRefresh, ordersRefresh, notification };
