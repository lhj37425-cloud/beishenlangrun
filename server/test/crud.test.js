'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, login } = require('./helpers');

const IMG = 'assets/img/team/test-photo.jpg';

function addStaticImage(db, url = IMG) {
  db.prepare(
    "INSERT INTO media (kind, storage, url, rel_path, original_name, mime, size_bytes) VALUES ('image','static',?,NULL,?,'image/jpeg',1000)"
  ).run(url, url.split('/').pop());
}

function teacherBody(overrides = {}) {
  return Object.assign({
    slug: 'test-teacher',
    name: '测试讲师',
    role: 'AI 讲师',
    tagline: '一句话介绍',
    highlights: ['亮点一'],
    bio: ['简介段落'],
    experience: ['经历一'],
    photoUrl: IMG,
    isFeatured: false,
    sortOrder: 50
  }, overrides);
}

test('create teacher defaults to unpublished', async () => {
  const { app, db } = makeApp();
  addStaticImage(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody());
  assert.equal(res.status, 201);
  assert.equal(res.body.data.isPublished, 0);
  assert.equal(res.body.data.slug, 'test-teacher');
  assert.equal(res.body.data.highlights[0], '亮点一');
  assert.equal(res.body.data.sortOrder, 50);
});

test('update teacher', async () => {
  const { app, db } = makeApp();
  addStaticImage(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const created = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody());
  const id = created.body.data.id;
  const res = await agent.put(`/api/admin/teachers/${id}`).set('X-BSLR-Admin', '1')
    .send(teacherBody({ name: '新名字', tagline: '新介绍', sortOrder: 10 }));
  assert.equal(res.status, 200);
  assert.equal(res.body.data.name, '新名字');
  assert.equal(res.body.data.sortOrder, 10);
});

test('duplicate slug returns 409', async () => {
  const { app, db } = makeApp();
  addStaticImage(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody());
  const res = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
    .send(teacherBody({ name: '另一个讲师' }));
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'SLUG_CONFLICT');
});

test('invalid field returns 400 with fields', async () => {
  const { app, db } = makeApp();
  addStaticImage(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
    .send(teacherBody({ slug: 'UPPER', name: '' }));
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.ok(res.body.error.fields.slug);
  assert.ok(res.body.error.fields.name);
  // 素材不存在
  const res2 = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
    .send(teacherBody({ slug: 'another', photoUrl: 'assets/img/nope/missing.jpg' }));
  assert.equal(res2.status, 400);
  assert.equal(res2.body.error.fields.photoUrl, '素材不存在');
});

test('soft delete hides from list and get', async () => {
  const { app, db } = makeApp();
  addStaticImage(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const created = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody());
  const id = created.body.data.id;
  const del = await agent.delete(`/api/admin/teachers/${id}`).set('X-BSLR-Admin', '1');
  assert.equal(del.status, 204);
  const list = await agent.get('/api/admin/teachers');
  assert.equal(list.body.data.total, 0);
  const get = await agent.get(`/api/admin/teachers/${id}`);
  assert.equal(get.status, 404);
});

test('reorder sets sort_order', async () => {
  const { app, db } = makeApp();
  addStaticImage(db, IMG);
  addStaticImage(db, 'assets/img/team/b.jpg');
  addStaticImage(db, 'assets/img/team/c.jpg');
  const agent = request.agent(app);
  await login(agent, 'editor');
  const ids = [];
  for (const slug of ['a', 'b', 'c']) {
    const r = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
      .send(teacherBody({ slug, photoUrl: slug === 'a' ? IMG : (slug === 'b' ? 'assets/img/team/b.jpg' : 'assets/img/team/c.jpg') }));
    ids.push(r.body.data.id);
  }
  const res = await agent.post('/api/admin/teachers/reorder').set('X-BSLR-Admin', '1')
    .send({ ids: [ids[2], ids[0], ids[1]] });
  assert.equal(res.status, 204);
  const list = await agent.get('/api/admin/teachers?sort=sortOrder&order=asc');
  assert.deepEqual(list.body.data.items.map((i) => i.id), [ids[2], ids[0], ids[1]]);
  // 无效 id → 400
  const bad = await agent.post('/api/admin/teachers/reorder').set('X-BSLR-Admin', '1')
    .send({ ids: [ids[0], 999] });
  assert.equal(bad.status, 400);
});

test('list filters by status and q', async () => {
  const { app, db } = makeApp();
  addStaticImage(db, IMG);
  addStaticImage(db, 'assets/img/team/b.jpg');
  const agent = request.agent(app);
  await login(agent, 'editor');
  const a = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody({ name: '张三', slug: 'zhang' }));
  const b = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
    .send(teacherBody({ name: '李四', slug: 'li', photoUrl: 'assets/img/team/b.jpg' }));
  await agent.post(`/api/admin/teachers/${a.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  const all = await agent.get('/api/admin/teachers?status=all');
  assert.equal(all.body.data.total, 2);
  const pub = await agent.get('/api/admin/teachers?status=published');
  assert.equal(pub.body.data.total, 1);
  assert.equal(pub.body.data.items[0].name, '张三');
  const off = await agent.get('/api/admin/teachers?status=offline');
  assert.equal(off.body.data.total, 1);
  assert.equal(off.body.data.items[0].name, '李四');
  const q = await agent.get('/api/admin/teachers?q=%E6%9D%8E'); // 「李」
  assert.equal(q.body.data.total, 1);
  // 分页非法值
  const bad = await agent.get('/api/admin/teachers?page=0');
  assert.equal(bad.status, 400);
});

test('non numeric id returns 404', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.get('/api/admin/teachers/abc');
  assert.equal(res.status, 404);
  const res2 = await agent.get('/api/admin/teachers/12x');
  assert.equal(res2.status, 404);
});

test('write actions are audited', async () => {
  const { app, db } = makeApp();
  addStaticImage(db);
  const agent = request.agent(app);
  await login(agent, 'admin');
  const created = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody());
  const id = created.body.data.id;
  await agent.post(`/api/admin/teachers/${id}/publish`).set('X-BSLR-Admin', '1');
  await agent.post(`/api/admin/teachers/${id}/unpublish`).set('X-BSLR-Admin', '1');
  await agent.delete(`/api/admin/teachers/${id}`).set('X-BSLR-Admin', '1');
  const actions = db.prepare('SELECT action FROM audit_logs WHERE entity = ? ORDER BY id').all('teachers').map((r) => r.action);
  assert.deepEqual(actions, ['create', 'publish', 'unpublish', 'delete']);
});

// ---------- 步骤 8：其余模块 ----------

const COVER = 'assets/img/news/cover.jpg';

function newsBody(overrides = {}) {
  return Object.assign({
    slug: 'test-news',
    title: '测试新闻',
    category: '合作签约',
    coverUrl: COVER,
    summary: '摘要',
    body: [
      { type: 'text', text: '第一段' },
      { type: 'image', src: 'assets/img/news/inline.jpg', caption: '插图' },
      { type: 'text', text: '第二段\n换行段落' }
    ],
    gallery: ['assets/img/news/g1.jpg'],
    publishDate: '2026-12-01',
    isPinned: false
  }, overrides);
}

function addNewsImages(db) {
  for (const url of [COVER, 'assets/img/news/inline.jpg', 'assets/img/news/g1.jpg']) {
    addStaticImage(db, url);
  }
}

test('news body is normalized on save', async () => {
  const { app, db } = makeApp();
  addNewsImages(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/news').set('X-BSLR-Admin', '1')
    .send(newsBody({
      body: [
        { type: 'text', text: '段落', extra: 'ignored' },
        { type: 'image', src: 'assets/img/news/inline.jpg', caption: '', hacker: 'x' }
      ]
    }));
  assert.equal(res.status, 201);
  const body = res.body.data.body;
  assert.deepEqual(body, [
    { type: 'text', text: '段落' },
    { type: 'image', src: 'assets/img/news/inline.jpg', caption: '' }
  ]);
  assert.deepEqual(res.body.data.gallery, ['assets/img/news/g1.jpg']);
  // 坏正文 → 400
  const bad = await agent.post('/api/admin/news').set('X-BSLR-Admin', '1')
    .send(newsBody({ slug: 'bad-news', body: [{ type: 'video', src: 'x' }] }));
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error.fields.body);
});

test('course saves ordered teachers and videos', async () => {
  const { app, db } = makeApp();
  addStaticImage(db, 'assets/img/team/t1.jpg');
  addStaticImage(db, 'assets/img/team/t2.jpg');
  addStaticImage(db, 'assets/img/courses/c1.jpg');
  addStaticImage(db, 'assets/img/courses/v1-cover.jpg');
  const agent = request.agent(app);
  await login(agent, 'editor');
  const t1 = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
    .send(teacherBody({ slug: 't1', photoUrl: 'assets/img/team/t1.jpg' }));
  const t2 = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
    .send(teacherBody({ slug: 't2', name: '讲师二', photoUrl: 'assets/img/team/t2.jpg' }));
  const v1 = await agent.post('/api/admin/videos').set('X-BSLR-Admin', '1')
    .send({ title: '片段一', coverUrl: 'assets/img/courses/v1-cover.jpg', sortOrder: 10 });
  const res = await agent.post('/api/admin/courses').set('X-BSLR-Admin', '1').send({
    slug: 'test-course',
    name: '测试课程',
    category: 'AIGC 课程',
    coverUrl: 'assets/img/courses/c1.jpg',
    summary: '目标',
    intro: '介绍',
    audience: '老师',
    facts: [['课时', '54']],
    outline: ['第一课'],
    outcomes: [['标题', '说明']],
    teacherIds: [t1.body.data.id, t2.body.data.id],
    videoIds: [v1.body.data.id],
    sortOrder: 20
  });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.data.teacherIds, [t1.body.data.id, t2.body.data.id]);
  assert.deepEqual(res.body.data.videoIds, [v1.body.data.id]);
  // GET 单条返回有序关联
  const got = await agent.get(`/api/admin/courses/${res.body.data.id}`);
  assert.deepEqual(got.body.data.teacherIds, [t1.body.data.id, t2.body.data.id]);
  assert.deepEqual(got.body.data.videoIds, [v1.body.data.id]);
  assert.deepEqual(got.body.data.facts, [['课时', '54']]);
  // 更新调换顺序
  const upd = await agent.put(`/api/admin/courses/${res.body.data.id}`).set('X-BSLR-Admin', '1').send({
    slug: 'test-course',
    name: '测试课程',
    coverUrl: 'assets/img/courses/c1.jpg',
    teacherIds: [t2.body.data.id, t1.body.data.id],
    videoIds: []
  });
  assert.equal(upd.status, 200);
  const got2 = await agent.get(`/api/admin/courses/${res.body.data.id}`);
  assert.deepEqual(got2.body.data.teacherIds, [t2.body.data.id, t1.body.data.id]);
  assert.deepEqual(got2.body.data.videoIds, []);
});

test('course rejects unknown teacher id', async () => {
  const { app, db } = makeApp();
  addStaticImage(db, 'assets/img/courses/c1.jpg');
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/courses').set('X-BSLR-Admin', '1').send({
    slug: 'bad-course',
    name: '坏课程',
    coverUrl: 'assets/img/courses/c1.jpg',
    teacherIds: [999]
  });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.fields.teacherIds);
});

test('video without file cannot be published', async () => {
  const { app, db } = makeApp();
  addStaticImage(db, 'assets/img/courses/v1-cover.jpg');
  const agent = request.agent(app);
  await login(agent, 'editor');
  const v = await agent.post('/api/admin/videos').set('X-BSLR-Admin', '1')
    .send({ title: '无文件视频', coverUrl: 'assets/img/courses/v1-cover.jpg' });
  const res = await agent.post(`/api/admin/videos/${v.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'PUBLISH_REQUIREMENT');
});
