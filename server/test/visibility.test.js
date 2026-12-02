'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { makeApp, login } = require('./helpers');

const IMG = 'assets/img/team/vis-photo.jpg';
const COVER = 'assets/img/news/vis-cover.jpg';
const VIDEO_URL = '/uploads/2026/12/aaaaaaaa-bbbb-cccc-dddd-eeeeffff0123.mp4';

function addMedia(db, url, kind = 'image') {
  db.prepare(
    "INSERT INTO media (kind, storage, url, rel_path, original_name, mime, size_bytes) VALUES (?, ?, ?, ?, ?, ?, 1000)"
  ).run(kind, url.startsWith('/uploads/') ? 'upload' : 'static', url, url.startsWith('/uploads/') ? '2026/12/x.mp4' : null, 'a.jpg', kind === 'image' ? 'image/jpeg' : 'video/mp4');
}

async function makePublishedSetup() {
  const ctx = makeApp();
  addMedia(ctx.db, IMG);
  addMedia(ctx.db, COVER);
  addMedia(ctx.db, VIDEO_URL, 'video');
  const agent = request.agent(ctx.app);
  await login(agent, 'editor');
  return { ...ctx, agent };
}

function teacherBody(slug) {
  return { slug, name: `讲师${slug}`, photoUrl: IMG, sortOrder: 10 };
}

function newsBody(slug, date) {
  return {
    slug, title: `新闻${slug}`, coverUrl: COVER, publishDate: date || '2026-11-01',
    body: [{ type: 'text', text: '正文' }], gallery: []
  };
}

/** 逐模块：上架前不可见 → 上架可见 → 下架不可见但后台保留 → 再上架可见。 */
for (const moduleName of ['teachers', 'news', 'videos', 'courses', 'cases']) {
  const key = { teachers: 'team', news: 'news', videos: 'videos', courses: 'courses', cases: 'cases' }[moduleName];

  test(`${moduleName} hidden until published`, async () => {
    const { app, db, agent } = await makePublishedSetup();
    const id = await createRecord(agent, db, moduleName);
    const data = await siteData(app);
    assert.equal(findItem(data, key, moduleName, id), undefined);
  });

  test(`${moduleName} visible after publish`, async () => {
    const { app, db, agent } = await makePublishedSetup();
    const id = await createRecord(agent, db, moduleName);
    await agent.post(`/api/admin/${moduleName}/${id}/publish`).set('X-BSLR-Admin', '1');
    const data = await siteData(app);
    assert.ok(findItem(data, key, moduleName, id), '应出现在网站数据中');
  });

  test(`${moduleName} hidden after unpublish but kept in admin`, async () => {
    const { app, db, agent } = await makePublishedSetup();
    const id = await createRecord(agent, db, moduleName);
    await agent.post(`/api/admin/${moduleName}/${id}/publish`).set('X-BSLR-Admin', '1');
    await agent.post(`/api/admin/${moduleName}/${id}/unpublish`).set('X-BSLR-Admin', '1');
    const data = await siteData(app);
    assert.equal(findItem(data, key, moduleName, id), undefined);
    const adminRow = await agent.get(`/api/admin/${moduleName}/${id}`);
    assert.equal(adminRow.status, 200, '后台仍可查看');
  });

  test(`${moduleName} visible again after republish`, async () => {
    const { app, db, agent } = await makePublishedSetup();
    const id = await createRecord(agent, db, moduleName);
    await agent.post(`/api/admin/${moduleName}/${id}/publish`).set('X-BSLR-Admin', '1');
    await agent.post(`/api/admin/${moduleName}/${id}/unpublish`).set('X-BSLR-Admin', '1');
    await agent.post(`/api/admin/${moduleName}/${id}/publish`).set('X-BSLR-Admin', '1');
    const data = await siteData(app);
    assert.ok(findItem(data, key, moduleName, id));
  });
}

async function siteData(app) {
  const res = await request(app).get('/api/public/site-data.json');
  return res.body;
}

function findItem(data, key, moduleName, id) {
  const list = key === 'videos' ? [] : data[key];
  if (key === 'videos') {
    // 视频体现在 courses.clips
    return data.courses.flatMap((c) => c.clips).find((c) => c.src === VIDEO_URL);
  }
  return (list || []).find((item) => item.id === `vis-${moduleName}`);
}

async function createRecord(agent, db, moduleName) {
  if (moduleName === 'teachers') {
    const r = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody(`vis-${moduleName}`));
    return r.body.data.id;
  }
  if (moduleName === 'news') {
    const r = await agent.post('/api/admin/news').set('X-BSLR-Admin', '1').send(newsBody(`vis-${moduleName}`));
    return r.body.data.id;
  }
  if (moduleName === 'videos') {
    // 视频需关联课程才出现在前台；建课程 + 视频，返回视频 id
    const course = await agent.post('/api/admin/courses').set('X-BSLR-Admin', '1').send({
      slug: 'vis-course', name: '课程', coverUrl: IMG, videoIds: []
    });
    const v = await agent.post('/api/admin/videos').set('X-BSLR-Admin', '1').send({
      title: '视频', coverUrl: IMG, fileUrl: VIDEO_URL
    });
    await agent.put(`/api/admin/courses/${course.body.data.id}`).set('X-BSLR-Admin', '1').send({
      slug: 'vis-course', name: '课程', coverUrl: IMG, videoIds: [v.body.data.id]
    });
    await agent.post(`/api/admin/courses/${course.body.data.id}/publish`).set('X-BSLR-Admin', '1');
    return v.body.data.id;
  }
  if (moduleName === 'courses') {
    const r = await agent.post('/api/admin/courses').set('X-BSLR-Admin', '1').send({
      slug: `vis-${moduleName}`, name: '课程', coverUrl: IMG
    });
    return r.body.data.id;
  }
  // cases
  const r = await agent.post('/api/admin/cases').set('X-BSLR-Admin', '1').send({
    slug: `vis-${moduleName}`, title: '案例', imageUrl: IMG
  });
  return r.body.data.id;
}

test('soft deleted item never visible', async () => {
  const { app, db, agent } = await makePublishedSetup();
  const id = await createRecord(agent, db, 'news');
  await agent.post(`/api/admin/news/${id}/publish`).set('X-BSLR-Admin', '1');
  await agent.delete(`/api/admin/news/${id}`).set('X-BSLR-Admin', '1');
  const data = await siteData(app);
  assert.equal(data.news.find((n) => n.id === 'vis-news'), undefined);
});

test('unpublished teacher removed from course teacherIds', async () => {
  const { app, db, agent } = await makePublishedSetup();
  const t = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1').send(teacherBody('vis-teacher'));
  await agent.post(`/api/admin/teachers/${t.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  const c = await agent.post('/api/admin/courses').set('X-BSLR-Admin', '1').send({
    slug: 'vis-course', name: '课程', coverUrl: IMG, teacherIds: [t.body.data.id]
  });
  await agent.post(`/api/admin/courses/${c.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  let data = await siteData(app);
  assert.deepEqual(data.courses[0].teacherIds, ['vis-teacher']);
  await agent.post(`/api/admin/teachers/${t.body.data.id}/unpublish`).set('X-BSLR-Admin', '1');
  data = await siteData(app);
  assert.deepEqual(data.courses[0].teacherIds, []);
});

test('unpublished video removed from course clips', async () => {
  const { app, db, agent } = await makePublishedSetup();
  const v = await agent.post('/api/admin/videos').set('X-BSLR-Admin', '1').send({
    title: '视频', coverUrl: IMG, fileUrl: VIDEO_URL
  });
  await agent.post(`/api/admin/videos/${v.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  const c = await agent.post('/api/admin/courses').set('X-BSLR-Admin', '1').send({
    slug: 'vis-course', name: '课程', coverUrl: IMG, videoIds: [v.body.data.id]
  });
  await agent.post(`/api/admin/courses/${c.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  let data = await siteData(app);
  assert.equal(data.courses[0].clips.length, 1);
  await agent.post(`/api/admin/videos/${v.body.data.id}/unpublish`).set('X-BSLR-Admin', '1');
  data = await siteData(app);
  assert.deepEqual(data.courses[0].clips, []);
});

test('news pinned first then date desc', async () => {
  const { app, db, agent } = await makePublishedSetup();
  for (const [slug, date] of [['n-old', '2026-10-01'], ['n-new', '2026-11-15'], ['n-mid', '2026-10-20']]) {
    const r = await agent.post('/api/admin/news').set('X-BSLR-Admin', '1').send(newsBody(slug, date));
    await agent.post(`/api/admin/news/${r.body.data.id}/publish`).set('X-BSLR-Admin', '1');
  }
  let data = await siteData(app);
  assert.deepEqual(data.news.map((n) => n.id), ['n-new', 'n-mid', 'n-old']);
  // 置顶 n-old → 排第一
  const pinned = data.news.find((n) => n.id === 'n-old');
  const rowId = db.prepare('SELECT id FROM news WHERE slug = ?').get('n-old').id;
  await agent.put(`/api/admin/news/${rowId}`).set('X-BSLR-Admin', '1')
    .send(newsBody('n-old', '2026-10-01'));
  db.prepare('UPDATE news SET is_pinned = 1 WHERE id = ?').run(rowId);
  data = await siteData(app);
  assert.equal(data.news[0].id, 'n-old');
  assert.deepEqual(data.news.slice(1).map((n) => n.id), ['n-new', 'n-mid']);
});

test('team ordered by sort_order', async () => {
  const { app, db, agent } = await makePublishedSetup();
  for (const [slug, order] of [['t-b', 20], ['t-a', 10], ['t-c', 30]]) {
    const r = await agent.post('/api/admin/teachers').set('X-BSLR-Admin', '1')
      .send(teacherBody(slug));
    await agent.post(`/api/admin/teachers/${r.body.data.id}/publish`).set('X-BSLR-Admin', '1');
    db.prepare('UPDATE teachers SET sort_order = ? WHERE slug = ?').run(order, slug);
  }
  const data = await siteData(app);
  assert.deepEqual(data.team.map((t) => t.id), ['t-a', 't-b', 't-c']);
});

test('site-data.js escapes </script>', async () => {
  const { app, db, agent } = await makePublishedSetup();
  const r = await agent.post('/api/admin/news').set('X-BSLR-Admin', '1')
    .send(newsBody('xss-news'));
  await agent.put(`/api/admin/news/${r.body.data.id}`).set('X-BSLR-Admin', '1')
    .send(newsBody('xss-news'));
  db.prepare("UPDATE news SET title = '</script><script>alert(1)</script>' WHERE id = ?").run(r.body.data.id);
  db.prepare('UPDATE news SET is_published = 1 WHERE id = ?').run(r.body.data.id);
  const res = await request(app).get('/api/public/site-data.js');
  assert.equal(res.status, 200);
  // 原文中的 < 已被转义，不出现字面 </script>
  assert.ok(!res.text.slice(20).includes('</script>'));
  assert.ok(res.text.includes('\\u003c'));
});

test('site-data has no-store header', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/api/public/site-data.js');
  assert.equal(res.status, 200);
  assert.match(res.headers['cache-control'], /no-store/);
  assert.match(res.headers['content-type'], /application\/javascript/);
});

test('public api needs no login', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/api/public/site-data.json');
  assert.equal(res.status, 200);
  assert.ok(res.body.team !== undefined);
});
