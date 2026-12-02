'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, login } = require('./helpers');

test('login sets httponly samesite cookie', async () => {
  const { app, db } = makeApp();
  const res = await request(app)
    .post('/api/admin/auth/login')
    .set('X-BSLR-Admin', '1')
    .send({ username: 'admin', password: 'Passw0rd123' });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.username, 'admin');
  const cookie = res.headers['set-cookie'][0];
  assert.ok(cookie.includes('bslr_admin='));
  assert.ok(/HttpOnly/i.test(cookie));
  assert.ok(/SameSite=Strict/i.test(cookie));
  assert.ok(/Path=\//i.test(cookie));
  // 库中只存哈希
  const row = db.prepare('SELECT token_hash FROM admin_sessions LIMIT 1').get();
  assert.ok(!row.token_hash.includes('bslr_admin'));
  assert.match(row.token_hash, /^[0-9a-f]{64}$/);
});

test('wrong password returns 401 BAD_CREDENTIALS', async () => {
  const { app } = makeApp();
  const res = await request(app)
    .post('/api/admin/auth/login')
    .set('X-BSLR-Admin', '1')
    .send({ username: 'admin', password: 'WrongPass123' });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'BAD_CREDENTIALS');
});

test('sixth failed login returns 429', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  for (let i = 0; i < 5; i++) {
    const res = await agent
      .post('/api/admin/auth/login')
      .set('X-BSLR-Admin', '1')
      .send({ username: 'admin', password: 'WrongPass123' });
    assert.equal(res.status, 401);
  }
  const sixth = await agent
    .post('/api/admin/auth/login')
    .set('X-BSLR-Admin', '1')
    .send({ username: 'admin', password: 'Passw0rd123' });
  assert.equal(sixth.status, 429);
  assert.equal(sixth.body.error.code, 'TOO_MANY_ATTEMPTS');
});

test('admin api requires login', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/api/admin/teachers');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'UNAUTHENTICATED');
});

test('post without X-BSLR-Admin header is rejected', async () => {
  const { app } = makeApp();
  const res = await request(app)
    .post('/api/admin/auth/login')
    .send({ username: 'admin', password: 'Passw0rd123' });
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'CSRF_REJECTED');
});

test('logout invalidates session', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  const me1 = await agent.get('/api/admin/auth/me');
  assert.equal(me1.status, 200);
  const out = await agent.post('/api/admin/auth/logout').set('X-BSLR-Admin', '1');
  assert.equal(out.status, 204);
  const me2 = await agent.get('/api/admin/auth/me');
  assert.equal(me2.status, 401);
});

test('expired session returns 401', async () => {
  const { app, db } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  db.prepare('UPDATE admin_sessions SET expires_at = ?').run('2000-01-01T00:00:00.000Z');
  const res = await agent.get('/api/admin/auth/me');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'UNAUTHENTICATED');
});

test('change password requires old password', async () => {
  const { app, db } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'admin');
  const res = await agent
    .post('/api/admin/auth/password')
    .set('X-BSLR-Admin', '1')
    .send({ oldPassword: 'WrongOld123', newPassword: 'NewPassw0rd456' });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  // 弱新密码也要拒绝
  const res2 = await agent
    .post('/api/admin/auth/password')
    .set('X-BSLR-Admin', '1')
    .send({ oldPassword: 'Passw0rd123', newPassword: 'weak' });
  assert.equal(res2.status, 400);
});

test('inactive user cannot login', async () => {
  const { app, db } = makeApp();
  db.prepare('UPDATE admin_users SET is_active = 0 WHERE username = ?').run('admin');
  const res = await request(app)
    .post('/api/admin/auth/login')
    .set('X-BSLR-Admin', '1')
    .send({ username: 'admin', password: 'Passw0rd123' });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'BAD_CREDENTIALS');
});
