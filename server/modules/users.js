'use strict';
const express = require('express');
const { AppError, ValidationError, notFound } = require('../lib/errors');
const { hashPassword, validatePasswordStrength } = require('../lib/password');
const { deleteUserSessions } = require('../lib/session');
const { writeAudit } = require('../lib/audit');

function userPublic(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    role: u.role,
    isActive: !!u.is_active,
    lastLoginAt: u.last_login_at,
    createdAt: u.created_at,
    updatedAt: u.updated_at
  };
}

function parseId(raw) {
  if (!/^\d+$/.test(String(raw))) throw notFound();
  return Number(raw);
}

module.exports = function userRoutes(db) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      let page = 1, pageSize = 20;
      if (req.query.page !== undefined) {
        page = Number(req.query.page);
        if (!Number.isInteger(page) || page < 1) throw new ValidationError({ page: 'page 必须 ≥ 1' });
      }
      if (req.query.pageSize !== undefined) {
        pageSize = Number(req.query.pageSize);
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new ValidationError({ pageSize: 'pageSize 需在 1–100 之间' });
      }
      const total = db.prepare('SELECT COUNT(*) c FROM admin_users').get().c;
      const items = db.prepare('SELECT * FROM admin_users ORDER BY id LIMIT ? OFFSET ?')
        .all(pageSize, (page - 1) * pageSize);
      res.json({ data: { items: items.map(userPublic), total, page, pageSize } });
    } catch (e) {
      next(e);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const b = req.body || {};
      const username = typeof b.username === 'string' ? b.username.trim() : '';
      const displayName = typeof b.displayName === 'string' ? b.displayName.trim() : '';
      const role = b.role;
      const password = typeof b.password === 'string' ? b.password : '';
      const fields = {};
      if (!/^[a-z0-9_]{3,32}$/.test(username)) fields.username = '只能是 3–32 位小写字母、数字、下划线';
      if (displayName.length > 100) fields.displayName = '最长 100 字';
      if (!['admin', 'editor'].includes(role)) fields.role = '只能是 admin 或 editor';
      const strengthError = validatePasswordStrength(password);
      if (strengthError) fields.password = strengthError;
      if (Object.keys(fields).length) throw new ValidationError(fields);
      if (db.prepare('SELECT id FROM admin_users WHERE username = ?').get(username)) {
        throw new AppError(409, 'SLUG_CONFLICT', '用户名已存在');
      }
      const info = db.prepare(
        'INSERT INTO admin_users (username, password_hash, display_name, role, is_active) VALUES (?,?,?,?,1)'
      ).run(username, hashPassword(password), displayName, role);
      writeAudit(db, { req, action: 'user_create', entity: 'users', entityId: info.lastInsertRowid, detail: { username, role } });
      const row = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json({ data: userPublic(row) });
    } catch (e) {
      next(e);
    }
  });

  router.put('/:id', (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const user = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
      if (!user) throw notFound();
      const b = req.body || {};
      const displayName = typeof b.displayName === 'string' ? b.displayName.trim() : user.display_name;
      let role = b.role === undefined ? user.role : b.role;
      let isActive = b.isActive === undefined ? !!user.is_active : b.isActive;
      const password = typeof b.password === 'string' ? b.password : '';
      const fields = {};
      if (displayName.length > 100) fields.displayName = '最长 100 字';
      if (!['admin', 'editor'].includes(role)) fields.role = '只能是 admin 或 editor';
      if (b.isActive !== undefined && typeof b.isActive !== 'boolean') fields.isActive = '必须是布尔值';
      if (password && validatePasswordStrength(password)) fields.password = validatePasswordStrength(password);
      if (Object.keys(fields).length) throw new ValidationError(fields);
      // 不能停用/降级自己（保证至少 1 个可用 admin）
      if (user.id === req.user.id && (isActive === false || role !== 'admin')) {
        throw new ValidationError({ isActive: '不能停用或降级自己' });
      }
      db.prepare('UPDATE admin_users SET display_name = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?')
        .run(displayName, role, isActive ? 1 : 0, new Date().toISOString(), id);
      if (password) {
        db.prepare('UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?')
          .run(hashPassword(password), new Date().toISOString(), id);
        deleteUserSessions(db, id);
      }
      if (!isActive) {
        deleteUserSessions(db, id); // 停用时删除其会话
      }
      writeAudit(db, { req, action: 'user_update', entity: 'users', entityId: id, detail: { username: user.username, role, isActive } });
      const row = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
      res.json({ data: userPublic(row) });
    } catch (e) {
      next(e);
    }
  });

  return router;
};
