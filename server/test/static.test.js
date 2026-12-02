'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, login } = require('./helpers');

test('serves index.html', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
  assert.ok(res.text.includes('北深朗润'));
  const res2 = await request(app).get('/news.html');
  assert.equal(res2.status, 200);
  const res3 = await request(app).get('/robots.txt');
  assert.equal(res3.status, 200);
});

test('blocks server source and data dir', async () => {
  const { app } = makeApp();
  for (const p of ['/server/app.js', '/data/x', '/.env', '/package.json', '/README.md', '/server/migrations/001_init.sql', '/deploy/nginx.conf.example']) {
    const res = await request(app).get(p);
    assert.equal(res.status, 404, `${p} 应 404`);
  }
});

test('admin index redirects to login when anonymous', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/admin/');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/admin/login.html');
});

test('admin login page is public', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/admin/login.html');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
  // 公开资源
  const css = await request(app).get('/admin/assets/admin.css');
  assert.equal(css.status, 200);
  const js = await request(app).get('/admin/assets/login.js');
  assert.equal(js.status, 200);
});

test('admin index served after login with no-store', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  const res = await agent.get('/admin/').set('Accept', 'text/html');
  assert.equal(res.status, 200);
  assert.match(res.headers['cache-control'], /no-store/);
  assert.match(res.headers['x-robots-tag'] || '', /noindex/);
  // 匿名请求受保护的 assets → 401
  const anon = await request(app).get('/admin/assets/admin.js');
  assert.equal(anon.status, 401);
});

test('uploads path traversal returns 404', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/uploads/%2e%2e/%2e%2e/package.json');
  assert.equal(res.status, 404);
});
