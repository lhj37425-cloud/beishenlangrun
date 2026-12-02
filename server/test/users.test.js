'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, login } = require('./helpers');

test('editor cannot list users', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.get('/api/admin/users');
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'FORBIDDEN');
  const logs = await agent.get('/api/admin/audit-logs');
  assert.equal(logs.status, 403);
});

test('admin creates editor', async () => {
  const { app, db } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  const res = await agent.post('/api/admin/users').set('X-BSLR-Admin', '1').send({
    username: 'neweditor', displayName: '新编辑', role: 'editor', password: 'Editor12345'
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.username, 'neweditor');
  assert.equal(res.body.data.role, 'editor');
  const row = db.prepare('SELECT * FROM admin_users WHERE username = ?').get('neweditor');
  assert.ok(row.password_hash.startsWith('scrypt$'));
  // 新用户可登录
  const agent2 = request.agent(app);
  const login2 = await agent2.post('/api/admin/auth/login').set('X-BSLR-Admin', '1')
    .send({ username: 'neweditor', password: 'Editor12345' });
  assert.equal(login2.status, 200);
  // 弱密码 / 坏角色 → 400
  const bad = await agent.post('/api/admin/users').set('X-BSLR-Admin', '1').send({
    username: 'weak', role: 'boss', password: 'short'
  });
  assert.equal(bad.status, 400);
});

test('admin cannot deactivate self', async () => {
  const { app, db } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  const selfId = db.prepare('SELECT id FROM admin_users WHERE username = ?').get('admin').id;
  const res = await agent.put(`/api/admin/users/${selfId}`).set('X-BSLR-Admin', '1')
    .send({ isActive: false });
  assert.equal(res.status, 400);
  const res2 = await agent.put(`/api/admin/users/${selfId}`).set('X-BSLR-Admin', '1')
    .send({ role: 'editor' });
  assert.equal(res2.status, 400);
});

test('deactivated user session revoked', async () => {
  const { app, db } = makeApp();
  // victim = editor，由 admin 登录后操作
  const victimAgent = request.agent(app);
  await login(victimAgent, 'editor');
  const me = await victimAgent.get('/api/admin/auth/me');
  assert.equal(me.status, 200);
  const adminAgent = request.agent(app);
  await login(adminAgent, 'admin');
  const editorId = db.prepare('SELECT id FROM admin_users WHERE username = ?').get('editor').id;
  const res = await adminAgent.put(`/api/admin/users/${editorId}`).set('X-BSLR-Admin', '1')
    .send({ isActive: false });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.isActive, false);
  const me2 = await victimAgent.get('/api/admin/auth/me');
  assert.equal(me2.status, 401);
});

test('audit log lists login and create actions', async () => {
  const { app, db } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  // 一次业务写操作
  db.prepare(
    "INSERT INTO media (kind, storage, url, rel_path, original_name, mime, size_bytes) VALUES ('image','static','assets/img/team/u.jpg',NULL,'u.jpg','image/jpeg',10)"
  ).run();
  await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send({
    slug: 'audit-teacher', name: '审计讲师', photoUrl: 'assets/img/team/u.jpg'
  });
  const res = await agent.get('/api/admin/audit-logs?pageSize=50');
  assert.equal(res.status, 200);
  const actions = res.body.data.items.map((i) => i.action);
  assert.ok(actions.includes('login'));
  assert.ok(actions.includes('create'));
  // 过滤 action
  const filtered = await agent.get('/api/admin/audit-logs?action=login');
  assert.ok(filtered.body.data.items.every((i) => i.action === 'login'));
});
