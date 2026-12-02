'use strict';
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { parseCookies, COOKIE_NAME, findSession } = require('../lib/session');

/** 后台页面的安全响应头（design.md 7.3）。 */
function adminHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'"
  );
}

/**
 * 后台页面路由：/admin → 302 /admin/；
 * 公开：login.html、assets/admin.css、assets/login.js；
 * 其余 /admin/*（含 /admin/ 首页）需要登录（HTML 302 到登录页，assets 401）。
 */
function adminPages(adminDir, db) {
  const router = express.Router({ strict: true });

  const PUBLIC_PATHS = new Set(['', '/', '/login.html', '/assets/admin.css', '/assets/login.js']);

  const auth = (req, res, next) => {
    const session = findSession(db, parseCookies(req.headers.cookie)[COOKIE_NAME]);
    if (session) {
      req.user = { id: session.u_id, username: session.username, displayName: session.display_name, role: session.role };
      return next();
    }
    // HTML 页面请求（非静态资源）→ 302 登录页；其余（JS/CSS 等资产）→ 401
    const p = req.path;
    const isPage = p === '/' || p === '' || p.endsWith('.html');
    if (isPage) {
      adminHeaders(res);
      return res.redirect(302, '/admin/login.html');
    }
    return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '请先登录' } });
  };

  router.get('/admin', (req, res) => {
    res.redirect(302, '/admin/');
  });

  router.use('/admin', (req, res, next) => {
    adminHeaders(res);
    // /admin/ 即 index.html，需要登录；仅 login.html / admin.css / login.js 公开
    if (PUBLIC_PATHS.has(req.path) && req.path !== '/' && req.path !== '') {
      return next();
    }
    return auth(req, res, next);
  });

  router.use('/admin', express.static(adminDir, { dotfiles: 'deny', index: 'index.html' }));
  return router;
}

/**
 * 网站静态（开发 SERVE_STATIC=1）：白名单直出。
 * 只放行 /、根目录存在的 *.html、/assets/**、/robots.txt、/sitemap.xml；其余 404。
 */
function siteStatic(repoRoot) {
  const router = express.Router();
  const rootHtml = new Set(fs.readdirSync(repoRoot).filter((f) => f.endsWith('.html')));

  const allowed = (p) => {
    if (p === '/' || p === '/index.html') return true;
    if (p === '/robots.txt' || p === '/sitemap.xml') return true;
    if (p.startsWith('/assets/')) return !p.includes('..') && !p.split('/').includes('.');
    if (p.startsWith('/') && p.endsWith('.html')) return rootHtml.has(p.slice(1));
    return false;
  };

  router.use((req, res, next) => {
    if (!allowed(req.path)) {
      return res.status(404).sendFile(path.join(repoRoot, '404.html'));
    }
    next();
  });

  router.use(express.static(repoRoot, { dotfiles: 'deny', index: 'index.html' }));
  return router;
}

/** 上传目录静态服务（开发）。 */
function uploadsStatic(uploadDir) {
  const router = express.Router();
  router.use('/uploads', express.static(uploadDir, { dotfiles: 'deny', index: false, fallthrough: false }));
  return router;
}

module.exports = { adminPages, siteStatic, uploadsStatic };
