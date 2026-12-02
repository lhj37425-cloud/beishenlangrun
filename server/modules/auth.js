'use strict';
const express = require('express');
const { AppError } = require('../lib/errors');
const { verifyPassword, validatePasswordStrength } = require('../lib/password');
const { createSession, deleteSession, deleteUserSessions, purgeExpired, COOKIE_NAME, findSession, parseCookies } = require('../lib/session');
const { writeAudit } = require('../lib/audit');

/** 登录限流（内存）：key = ip|username，15 分钟窗口内失败 5 次后第 6 次 429。 */
const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

function pruneAttempts(now) {
  for (const [k, v] of attempts) {
    if (v.resetAt <= now) attempts.delete(k);
  }
}

function tooManyAttempts(ip, username) {
  pruneAttempts(Date.now());
  const v = attempts.get(`${ip}|${username}`);
  return !!(v && v.failures >= MAX_FAILURES);
}

function recordFailure(ip, username) {
  const key = `${ip}|${username}`;
  const now = Date.now();
  const v = attempts.get(key);
  if (!v || v.resetAt <= now) {
    attempts.set(key, { failures: 1, resetAt: now + WINDOW_MS });
  } else {
    v.failures += 1;
  }
}

function clearAttempts(ip, username) {
  attempts.delete(`${ip}|${username}`);
}

/** 仅测试用：清空登录限流状态。 */
function resetLoginAttempts() {
  attempts.clear();
}

// 用户不存在时的假哈希，防计时枚举
const DUMMY_HASH = require('../lib/password').hashPassword('bslr-dummy-password-1');

function userPublic(u) {
  return { id: u.id, username: u.username, displayName: u.display_name, role: u.role };
}

module.exports = authRoutes;
module.exports.resetLoginAttempts = resetLoginAttempts;

function authRoutes(db, config) {
  const router = express.Router();

  router.post('/login', (req, res, next) => {
    try {
      const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const ip = req.ip || '';
      if (!username || !password) {
        throw new AppError(400, 'VALIDATION_ERROR', '用户名和密码不能为空', { fields: { username: '必填', password: '必填' } });
      }
      if (tooManyAttempts(ip, username)) {
        writeAudit(db, { req, action: 'login_failed', entity: 'auth', detail: { username, reason: 'too_many_attempts' } });
        throw new AppError(429, 'TOO_MANY_ATTEMPTS', '尝试次数过多，请稍后再试');
      }
      const user = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username);
      const ok = user && user.is_active
        ? verifyPassword(password, user.password_hash)
        : (verifyPassword(password, DUMMY_HASH), false);
      if (!ok) {
        recordFailure(ip, username);
        writeAudit(db, { req, action: 'login_failed', entity: 'auth', detail: { username } });
        throw new AppError(401, 'BAD_CREDENTIALS', '用户名或密码错误');
      }
      clearAttempts(ip, username);
      purgeExpired(db);
      const meta = { ttlHours: config.sessionTtlHours, ip: req.ip, userAgent: req.headers['user-agent'] };
      const { token, expiresAt } = createSession(db, user.id, meta);
      db.prepare('UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?')
        .run(new Date().toISOString(), new Date().toISOString(), user.id);
      writeAudit(db, { req, action: 'login', entity: 'auth', detail: { username } });
      const cookie = [
        `${COOKIE_NAME}=${encodeURIComponent(token)}`,
        'HttpOnly',
        'SameSite=Strict',
        'Path=/',
        `Max-Age=${Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)}`
      ];
      if (config.cookieSecure) cookie.push('Secure');
      res.setHeader('Set-Cookie', cookie.join('; '));
      res.status(200).json({ user: userPublic(user) });
    } catch (e) {
      next(e);
    }
  });

  // 后续路由需要登录
  router.use((req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const session = findSession(db, cookies[COOKIE_NAME]);
    if (!session) {
      return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '请先登录' } });
    }
    req.user = { id: session.u_id, username: session.username, displayName: session.display_name, role: session.role };
    req.sessionTokenHash = session.token_hash;
    next();
  });

  router.post('/logout', (req, res) => {
    deleteSession(db, parseCookies(req.headers.cookie)[COOKIE_NAME]);
    writeAudit(db, { req, action: 'logout', entity: 'auth' });
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    res.status(204).end();
  });

  router.get('/me', (req, res) => {
    const u = db.prepare('SELECT id, username, display_name, role FROM admin_users WHERE id = ?').get(req.user.id);
    res.json({ user: userPublic(u) });
  });

  router.post('/password', (req, res, next) => {
    try {
      const oldPassword = typeof req.body.oldPassword === 'string' ? req.body.oldPassword : '';
      const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
      const user = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(req.user.id);
      if (!verifyPassword(oldPassword, user.password_hash)) {
        throw new AppError(400, 'VALIDATION_ERROR', '原密码不正确', { fields: { oldPassword: '原密码不正确' } });
      }
      const strengthError = validatePasswordStrength(newPassword);
      if (strengthError) {
        throw new AppError(400, 'VALIDATION_ERROR', '新密码不合规', { fields: { newPassword: strengthError } });
      }
      const { hashPassword } = require('../lib/password');
      db.prepare('UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?')
        .run(hashPassword(newPassword), new Date().toISOString(), user.id);
      deleteUserSessions(db, user.id, req.sessionTokenHash);
      writeAudit(db, { req, action: 'password_change', entity: 'auth', detail: { username: user.username } });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
};
