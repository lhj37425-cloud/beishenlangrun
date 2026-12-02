'use strict';
const crypto = require('node:crypto');

const COOKIE_NAME = 'bslr_admin';

function nowIso() {
  return new Date().toISOString();
}

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

/** 登录成功：生成 token（明文只返回一次），库中只存 sha256。 */
function createSession(db, userId, { ttlHours, ip, userAgent } = {}) {
  const ttl = ttlHours && ttlHours > 0 ? ttlHours : 12;
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + ttl * 3600 * 1000).toISOString();
  db.prepare(`INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip, user_agent) VALUES (?,?,?,?,?)`)
    .run(tokenHash, userId, expiresAt, ip || null, userAgent || null);
  return { token, tokenHash, expiresAt, ttlHours: ttl };
}

/** 查会话：返回 {session, user} 或 null。 */
function findSession(db, token) {
  if (!token || typeof token !== 'string') return null;
  const session = db.prepare(
    `SELECT s.*, u.id AS u_id, u.username, u.display_name, u.role, u.is_active
     FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = ?`
  ).get(sha256(token));
  if (!session) return null;
  if (session.expires_at <= nowIso()) return null;
  if (!session.is_active) return null;
  return session;
}

function deleteSession(db, token) {
  if (!token || typeof token !== 'string') return;
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha256(token));
}

/** 删除某用户全部会话（可保留 exceptHash 一条）。 */
function deleteUserSessions(db, userId, exceptHash) {
  if (exceptHash) {
    db.prepare('DELETE FROM admin_sessions WHERE user_id = ? AND token_hash != ?').run(userId, exceptHash);
  } else {
    db.prepare('DELETE FROM admin_sessions WHERE user_id = ?').run(userId);
  }
}

function purgeExpired(db) {
  return db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(nowIso()).changes;
}

/** 手写 Cookie 解析（不引 cookie-parser）。 */
function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

/** requireAuth 中间件：校验 Cookie，成功挂 req.user，JSON 401 / 页面 302。 */
function requireAuth(db) {
  return (req, res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const session = findSession(db, cookies[COOKIE_NAME]);
    if (!session) {
      if (req.path.startsWith('/api/')) {
        return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '请先登录' } });
      }
      const accepts = String(req.headers.accept || '');
      if (accepts.includes('text/html')) {
        return res.redirect(302, '/admin/login.html');
      }
      return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '请先登录' } });
    }
    req.user = { id: session.u_id, username: session.username, displayName: session.display_name, role: session.role };
    req.sessionTokenHash = session.token_hash;
    next();
  };
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: '权限不足' } });
    }
    next();
  };
}

module.exports = {
  COOKIE_NAME,
  createSession, findSession, deleteSession, deleteUserSessions, purgeExpired,
  parseCookies, requireAuth, requireRole
};
