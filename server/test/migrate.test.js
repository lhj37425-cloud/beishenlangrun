'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { openDb } = require('../db/connection');
const { migrate } = require('../db/migrate');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');
const TABLES = [
  'schema_migrations', 'admin_users', 'admin_sessions', 'audit_logs',
  'teachers', 'news', 'videos', 'courses', 'course_teachers', 'course_videos',
  'cases', 'media'
];

test('migrate creates all tables', () => {
  const db = openDb(':memory:');
  migrate(db, MIGRATIONS_DIR);
  const names = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all().map((r) => r.name);
  for (const t of TABLES) assert.ok(names.includes(t), `缺少表 ${t}`);
  db.close();
});

test('migrate is idempotent', () => {
  const db = openDb(':memory:');
  const n1 = migrate(db, MIGRATIONS_DIR);
  const n2 = migrate(db, MIGRATIONS_DIR);
  assert.equal(n2, 0);
  assert.equal(n1 >= 1, true);
  const versions = db.prepare('SELECT version FROM schema_migrations').all();
  assert.deepEqual(versions.map((v) => v.version), ['001_init']);
  db.close();
});

test('foreign keys are enabled', () => {
  const db = openDb(':memory:');
  migrate(db, MIGRATIONS_DIR);
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
  assert.throws(() => {
    db.prepare(`INSERT INTO course_teachers (course_id, teacher_id, position) VALUES (999, 999, 0)`).run();
  });
  db.close();
});
