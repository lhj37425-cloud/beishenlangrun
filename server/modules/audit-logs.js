'use strict';
const express = require('express');
const { ValidationError } = require('../lib/errors');

module.exports = function auditLogRoutes(db) {
  const router = express.Router();

  const ACTIONS = ['login', 'login_failed', 'logout', 'create', 'update', 'publish', 'unpublish',
    'delete', 'reorder', 'upload', 'password_change', 'user_create', 'user_update'];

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
      const where = [];
      const params = [];
      if (req.query.action !== undefined && req.query.action !== '') {
        const action = String(req.query.action);
        if (!ACTIONS.includes(action)) throw new ValidationError({ action: '未知的 action' });
        where.push('action = ?');
        params.push(action);
      }
      if (req.query.entity !== undefined && req.query.entity !== '') {
        where.push('entity = ?');
        params.push(String(req.query.entity));
      }
      if (req.query.username !== undefined && req.query.username !== '') {
        where.push('username LIKE ?');
        params.push(`%${String(req.query.username)}%`);
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const total = db.prepare(`SELECT COUNT(*) c FROM audit_logs ${whereSql}`).get(...params).c;
      const items = db.prepare(
        `SELECT id, user_id, username, action, entity, entity_id, detail_json, ip, created_at
         FROM audit_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`
      ).all(...params, pageSize, (page - 1) * pageSize);
      res.json({
        data: {
          items: items.map((r) => ({
            id: r.id,
            userId: r.user_id,
            username: r.username,
            action: r.action,
            entity: r.entity,
            entityId: r.entity_id,
            detail: JSON.parse(r.detail_json || '{}'),
            ip: r.ip,
            createdAt: r.created_at
          })),
          total, page, pageSize
        }
      });
    } catch (e) {
      next(e);
    }
  });

  return router;
};
