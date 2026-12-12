require('dotenv').config();
const { getConfig } = require('./config');
const { createApp } = require('./app');
const db = require('./db');

let config;
try {
  config = getConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(
    `TalentHub running at http://localhost:${config.port} (DB: ${config.dbClient})`
  );
});

function shutdown(signal) {
  console.log(`Received ${signal}; shutting down TalentHub gracefully...`);
  server.close(async () => {
    try {
      if (typeof db.close === 'function') {
        await db.close();
      }
    } finally {
      process.exit(0);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
