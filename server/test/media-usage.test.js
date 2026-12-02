'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, login } = require('./helpers');
const { findMediaUsages } = require('../lib/media-usage');

const IMG = 'assets/img/news/media-test.jpg';
const BODY_IMG = 'assets/img/news/body-inline.jpg';

function addMedia(db, url) {
  return db.prepare(
    "INSERT INTO media (kind, storage, url, rel_path, original_name, mime, size_bytes) VALUES ('image','static',?,NULL,?,'image/jpeg',1000)"
  ).run(url, url.split('/').pop()).lastInsertRowid;
}

function addNewsImages(db) {
  addMedia(db, IMG);
  addMedia(db, BODY_IMG);
}

test('media used in news body cannot be deleted', async () => {
  const { app, db } = makeApp();
  addNewsImages(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const news = await agent.post('/api/admin/news').set('X-BSLR-Admin', '1').send({
    slug: 'media-news', title: '引用素材的新闻', coverUrl: IMG, publishDate: '2026-12-01',
    body: [
      { type: 'text', text: '一段文字' },
      { type: 'image', src: BODY_IMG, caption: '正文插图' }
    ],
    gallery: []
  });
  assert.equal(news.status, 201);
  const mediaId = db.prepare('SELECT id FROM media WHERE url = ?').get(BODY_IMG).id;
  const res = await agent.delete(`/api/admin/media/${mediaId}`).set('X-BSLR-Admin', '1');
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'MEDIA_IN_USE');
  assert.ok(Array.isArray(res.body.error.usages));
  assert.equal(res.body.error.usages[0].module, 'news');
  // 素材仍在
  assert.ok(db.prepare('SELECT id FROM media WHERE url = ? AND deleted_at IS NULL').get(BODY_IMG));
});

test('unused media can be deleted', async () => {
  const { app, db } = makeApp();
  const id = addMedia(db, IMG);
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.delete(`/api/admin/media/${id}`).set('X-BSLR-Admin', '1');
  assert.equal(res.status, 204);
  const row = db.prepare('SELECT deleted_at FROM media WHERE id = ?').get(id);
  assert.ok(row.deleted_at !== null, '应为软删除');
  // 已删除素材不再出现在列表
  const list = await agent.get('/api/admin/media?kind=image');
  assert.equal(list.body.data.total, 0);
});

test('usages lists referencing items', async () => {
  const { app, db } = makeApp();
  addNewsImages(db);
  const agent = request.agent(app);
  await login(agent, 'editor');
  // 封面引用 + 正文引用 + gallery 引用
  await agent.post('/api/admin/news').set('X-BSLR-Admin', '1').send({
    slug: 'u1', title: '新闻一', coverUrl: IMG, publishDate: '2026-12-01',
    body: [{ type: 'image', src: BODY_IMG }], gallery: [IMG]
  });
  await agent.post('/api/admin/news').set('X-BSLR-Admin', '1').send({
    slug: 'u2', title: '新闻二', coverUrl: IMG, publishDate: '2026-12-02',
    body: [{ type: 'text', text: 'x' }], gallery: []
  });
  const mediaId = db.prepare('SELECT id FROM media WHERE url = ?').get(IMG).id;
  const usages = findMediaUsages(db, IMG);
  assert.equal(usages.length, 3);
  assert.ok(usages.every((u) => u.module === 'news'));
  assert.ok(usages.some((u) => u.title === '新闻一'));
  assert.ok(usages.some((u) => u.title === '新闻二'));
  // API 形式
  const res = await agent.get(`/api/admin/media/${mediaId}/usages`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 3);
});
