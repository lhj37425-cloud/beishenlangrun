'use strict';
const path = require('node:path');

/**
 * 读取环境变量并给出默认值（design.md 2.4）。
 * 数字键转 Number；布尔键 '1' → true；路径键 path.resolve（':memory:' 除外）。
 */
function loadConfig(env = process.env) {
  const num = (v, d) => (v === undefined || v === '' ? d : Number(v));
  const bool = (v, d) => (v === undefined || v === '' ? d : v === '1');
  const p = (v, d) => {
    if (v === undefined || v === '') return path.resolve(d);
    if (v === ':memory:') return v;
    return path.resolve(v);
  };
  return {
    port: num(env.PORT, 3000),
    host: env.HOST || '127.0.0.1',
    dbPath: p(env.DB_PATH, './data/bslr.sqlite'),
    uploadDir: p(env.UPLOAD_DIR, './data/uploads'),
    sessionTtlHours: num(env.SESSION_TTL_HOURS, 12),
    cookieSecure: bool(env.COOKIE_SECURE, false),
    trustProxy: bool(env.TRUST_PROXY, false),
    serveStatic: bool(env.SERVE_STATIC, true)
  };
}

module.exports = { loadConfig };
