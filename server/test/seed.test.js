'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { openDb } = require('../db/connection');
const { migrate } = require('../db/migrate');
const { seed } = require('../db/seed');
const { buildSiteData } = require('../modules/public');
const { readDataFile } = require('../db/seed');

const REPO_ROOT = path.join(__dirname, '..', '..');
const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

function makeDb() {
  const db = openDb(':memory:');
  migrate(db, MIGRATIONS_DIR);
  return db;
}

test('seed imports existing data counts', () => {
  const db = makeDb();
  const result = seed(db, { repoRoot: REPO_ROOT });
  assert.equal(result.skipped, false);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM teachers').get().c, 13);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM courses').get().c, 2);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM cases').get().c, 6);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM news').get().c, 2);
  // 视频草稿 = 课程 clips 总数
  const dataDir = path.join(REPO_ROOT, 'assets', 'data');
  const courses = readDataFile(path.join(dataDir, 'courses.js')).courses;
  const clipTotal = courses.reduce((a, c) => a + (c.clips || []).length, 0);
  const videoCount = db.prepare('SELECT COUNT(*) c FROM videos').get().c;
  assert.equal(videoCount, clipTotal);
  // 草稿全部未上架
  assert.equal(db.prepare('SELECT COUNT(*) c FROM videos WHERE is_published = 1').get().c, 0);
  // 内容全部已上架
  for (const t of ['teachers', 'news', 'courses', 'cases']) {
    assert.equal(db.prepare(`SELECT COUNT(*) c FROM ${t} WHERE is_published = 1`).get().c,
      db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c, `${t} 应全部上架`);
  }
  db.close();
});

test('seed is idempotent', () => {
  const db = makeDb();
  seed(db, { repoRoot: REPO_ROOT });
  const again = seed(db, { repoRoot: REPO_ROOT });
  assert.equal(again.skipped, true);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM teachers').get().c, 13);
  db.close();
});

test('seeded site-data matches original fields', () => {
  const db = makeDb();
  seed(db, { repoRoot: REPO_ROOT });
  const site = buildSiteData(db);
  const dataDir = path.join(REPO_ROOT, 'assets', 'data');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const team = clone(readDataFile(path.join(dataDir, 'team.js')).team);
  const news = clone(readDataFile(path.join(dataDir, 'news.js')).news);
  const cases = clone(readDataFile(path.join(dataDir, 'cases.js')).cases);

  for (const t of team) {
    const seeded = site.team.find((x) => x.id === t.id);
    assert.ok(seeded, `缺少讲师 ${t.id}`);
    assert.deepEqual(seeded, t);
  }
  for (const n of news) {
    const seeded = site.news.find((x) => x.id === n.id);
    assert.ok(seeded, `缺少新闻 ${n.id}`);
    const expect = { ...n };
    delete expect.hasVideo; // 丢弃 hasVideo
    expect.pinned = false; // 新增 pinned
    assert.deepEqual(seeded, expect);
  }
  for (const c of cases) {
    const seeded = site.cases.find((x) => x.id === c.id);
    assert.ok(seeded, `缺少案例 ${c.id}`);
    assert.deepEqual(seeded, c);
  }
  db.close();
});

test('create-admin rejects weak password', () => {
  const script = path.join(__dirname, '..', 'scripts', 'create-admin.js');
  const res = spawnSync(process.execPath, [script, '--username', 'weakadmin', '--role', 'admin'], {
    env: Object.assign({}, process.env, { ADMIN_INIT_PASSWORD: 'short1', DB_PATH: ':memory:' })
  });
  assert.equal(res.status, 1);
  assert.ok(String(res.stderr).includes('密码'));
  // 无密码也要退出码 1
  const res2 = spawnSync(process.execPath, [script, '--username', 'nopw', '--role', 'admin'], {
    env: Object.assign({}, process.env, { DB_PATH: ':memory:' })
  });
  assert.equal(res2.status, 1);
});
