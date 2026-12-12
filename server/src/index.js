require('dotenv').config();
const fs = require('fs');
const { getConfig } = require('./config');
const { createApp } = require('./app');
const { initializeDatabase } = require('./db-init');
const db = require('./db');

let config;
try {
  config = getConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

async function start() {
  if (config.dbClient === 'sqlite' && !fs.existsSync(config.sqlitePath)) {
    console.log(`SQLite database not found at ${config.sqlitePath}; initializing schema and demo data...`);
    await initializeDatabase();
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
        if (typeof db.closeDb === 'function') {
          await db.closeDb();
        }
      } finally {
        process.exit(0);
      }
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('Failed to start TalentHub:', err);
  process.exit(1);
});
