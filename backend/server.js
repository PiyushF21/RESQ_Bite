const http = require('node:http');
const env = require('./src/config/env');
const app = require('./src/app');
const db = require('./src/config/db');
const realtime = require('./src/services/realtime');
const { startDemoRefresh } = require('./src/services/demo');

const server = http.createServer(app);
const io = realtime.start(server);
const demoTimer = env.DEMO_MODE ? startDemoRefresh() : null;

server.listen(env.PORT, () => console.log(`Server running on port ${env.PORT}`));

// Finish requests in progress, then close connections, when the host stops the app.
let stopping = false;
const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal} received, shutting down`);
    setTimeout(() => process.exit(1), 10000).unref();
    clearInterval(demoTimer);
    await io.close();
    await db.end();
    process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
