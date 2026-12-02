'use strict';
const path = require('node:path');
const { openDb } = require('../db/connection');
const { migrate } = require('../db/migrate');
const { hashPassword, validatePasswordStrength } = require('../lib/password');

/**
 * 创建管理员：--username <name> --role admin|editor
 * 密码只从环境变量 ADMIN_INIT_PASSWORD 读取（不打印、不落盘）。
 */
function main() {
  const args = process.argv.slice(2);
  const get = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  const username = get('--username');
  const role = get('--role') || 'admin';
  const password = process.env.ADMIN_INIT_PASSWORD;

  if (!username || !/^[a-z0-9_]{3,32}$/.test(username)) {
    console.error('用法：ADMIN_INIT_PASSWORD=<密码> npm run create-admin -- --username <用户名> --role admin|editor');
    process.exit(1);
  }
  if (!['admin', 'editor'].includes(role)) {
    console.error('--role 只能是 admin 或 editor');
    process.exit(1);
  }
  if (!password) {
    console.error('请在环境变量 ADMIN_INIT_PASSWORD 中提供初始密码（不会打印、不会写入文件）。');
    process.exit(1);
  }
  const strengthError = validatePasswordStrength(password);
  if (strengthError) {
    console.error(`初始密码不合规：${strengthError}`);
    process.exit(1);
  }

  const config = require('../config').loadConfig();
  const db = openDb(config.dbPath);
  migrate(db);
  const exists = db.prepare('SELECT id FROM admin_users WHERE username = ?').get(username);
  if (exists) {
    console.error(`用户已存在：${username}（如需修改密码请在后台操作）`);
    db.close();
    process.exit(1);
  }
  db.prepare('INSERT INTO admin_users (username, password_hash, display_name, role, is_active) VALUES (?,?,?,?,1)')
    .run(username, hashPassword(password), username, role);
  console.log(`已创建用户：${username}（角色 ${role}）`);
  db.close();
}

main();
