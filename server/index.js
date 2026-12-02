'use strict';
const { loadConfig } = require('./config');
const { openDb } = require('./db/connection');
const { migrate } = require('./db/migrate');
const { purgeExpired } = require('./lib/session');

const config = loadConfig();
const db = openDb(config.dbPath);
migrate(db);
purgeExpired(db);

const { createApp } = require('./app');
const app = createApp({ db, config, repoRoot: process.cwd() });
app.listen(config.port, config.host, () => {
  console.log(`北深朗润官网服务已启动：http://${config.host}:${config.port}`);
});
