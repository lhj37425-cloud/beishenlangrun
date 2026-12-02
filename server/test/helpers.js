'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDb } = require('../db/connection');
const { migrate } = require('../db/migrate');
const { hashPassword } = require('../lib/password');
const { createApp } = require('../app');
const { resetLoginAttempts } = require('../modules/auth');

/** 每个测试建一个独立 app：内存库 + 临时上传目录 + admin/editor 账号。 */
function makeApp() {
  resetLoginAttempts();
  const db = openDb(':memory:');
  migrate(db, path.join(__dirname, '..', 'migrations'));
  const config = {
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'bslr-upload-')),
    sessionTtlHours: 12,
    cookieSecure: false,
    trustProxy: false,
    serveStatic: true
  };
  const insert = db.prepare(
    'INSERT INTO admin_users (username, password_hash, display_name, role, is_active) VALUES (?,?,?,?,1)'
  );
  insert.run('admin', hashPassword('Passw0rd123'), '管理员', 'admin');
  insert.run('editor', hashPassword('Passw0rd123'), '编辑', 'editor');
  const repoRoot = path.join(__dirname, '..', '..');
  const app = createApp({ db, config, repoRoot });
  return { app, db, config, repoRoot };
}

/** 登录并返回带 Cookie 与 X-BSLR-Admin 头的 supertest agent。 */
async function login(agent, username, password = 'Passw0rd123') {
  const res = await agent
    .post('/api/admin/auth/login')
    .set('X-BSLR-Admin', '1')
    .send({ username, password });
  if (res.status !== 200) throw new Error(`登录失败 ${res.status}: ${JSON.stringify(res.body)}`);
  return agent;
}

module.exports = { makeApp, login };
