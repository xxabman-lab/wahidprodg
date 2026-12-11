/**
 * Backward-compatible entry point delegating directly to the Full-Stack Express server (`server.js`).
 */
const srv = require('./server.js');
if (require.main === module) {
    srv.startServer();
}
module.exports = srv;
