'use strict';
const express = require('express');
const { AppError } = require('./lib/errors');
const { requireAuth, requireRole, purgeExpired, COOKIE_NAME } = require('./lib/session');
const authRoutes = require('./modules/auth');
const crudRoutes = require('./modules/crud');
const publicRoutes = require('./modules/public');
const mediaRoutes = require('./modules/media');
const userRoutes = require('./modules/users');
const auditLogRoutes = require('./modules/audit-logs');
const { adminPages, siteStatic, uploadsStatic } = require('./modules/static');

/**
 * createApp({db, config, repoRoot})：组装 express。测试也用它。
 */
function createApp({ db, config, repoRoot }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', true);

  // 健康检查（公开）
  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.use(express.json({ limit: '1mb' }));

  // CSRF：后台非 GET/HEAD 必须带 X-BSLR-Admin 头；Origin 必须同源
  app.use('/api/admin', requireAdminHeader);

  // 鉴权与账号
  app.use('/api/admin/auth', authRoutes(db, config));
  const requireLogin = requireAuth(db);
  app.use('/api/admin/users', requireLogin, requireRole('admin'), userRoutes(db));
  app.use('/api/admin/audit-logs', requireLogin, requireRole('admin'), auditLogRoutes(db));
  app.use('/api/admin', requireLogin, crudRoutes(db));
  app.use('/api/admin/media', requireLogin, mediaRoutes(db, config));

  // 公开接口（网站数据）
  app.use('/api/public', publicRoutes(db));

  // 后台页面（始终由 Node 输出并鉴权）
  app.use(adminPages(__dirname + '/admin-ui', db));

  // 网站静态与上传（仅开发 SERVE_STATIC=1）
  if (config.serveStatic) {
    app.use(siteStatic(repoRoot));
    app.use(uploadsStatic(config.uploadDir));
  }

  // 404
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: '接口不存在' } });
    } else {
      res.status(404).sendFile(`${repoRoot}/404.html`);
    }
  });

  // 错误处理中间件
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof AppError) {
      const body = { error: { code: err.code, message: err.message } };
      if (err.extra && err.extra.fields) body.error.fields = err.extra.fields;
      if (err.extra && err.extra.usages) body.error.usages = err.extra.usages;
      res.status(err.status).json(body);
      return;
    }
    // multer 等错误
    if (err && typeof err.code === 'string' && err.code.startsWith('LIMIT_')) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: '上传请求不合法' } });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: '请求体超过大小限制' } });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'JSON 解析失败' } });
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: '服务器内部错误' } });
  });

  return app;
}

/** CSRF 中间件：非 GET/HEAD 的 /api/admin/* 请求。 */
function requireAdminHeader(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const header = req.headers['x-bslr-admin'];
  if (header !== '1') {
    return res.status(403).json({ error: { code: 'CSRF_REJECTED', message: '缺少 X-BSLR-Admin 请求头' } });
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      const o = new URL(origin);
      const host = req.headers.host;
      if (o.host !== host) {
        return res.status(403).json({ error: { code: 'CSRF_REJECTED', message: '跨站请求被拒绝' } });
      }
    } catch {
      return res.status(403).json({ error: { code: 'CSRF_REJECTED', message: 'Origin 不合法' } });
    }
  }
  next();
}

module.exports = { createApp, purgeExpired };
