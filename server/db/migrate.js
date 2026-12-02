'use strict';
const fs = require('node:fs');
const path = require('node:path');

/**
 * 迁移执行器：按文件名升序应用 server/migrations/*.sql，
 * schema_migrations 表记录版本；每个文件在一个事务中执行，失败回滚并抛错。
 */
function migrate(db, migrationsDir) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
  const dir = migrationsDir || path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version));
  let count = 0;
  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    if (applied.has(version)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    const run = db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run(version, new Date().toISOString());
    });
    run();
    count++;
  }
  return count;
}

if (require.main === module) {
  const { openDb } = require('./connection');
  const { loadConfig } = require('../config');
  const config = loadConfig();
  const db = openDb(config.dbPath);
  const n = migrate(db);
  console.log(`已应用 ${n} 个新迁移（共 ${db.prepare('SELECT COUNT(*) c FROM schema_migrations').get().c} 个版本）。`);
  db.close();
}

module.exports = { migrate };
