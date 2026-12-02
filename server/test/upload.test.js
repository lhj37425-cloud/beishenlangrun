'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const request = require('supertest');
const { makeApp, login } = require('./helpers');
const { checkClientFile } = require('../admin-ui/assets/upload-rules');

const JPEG = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.from('JFIF..rest-of-jpeg-payload'.repeat(8))
]);

function h264Mp4(size = 1024) {
  const buf = Buffer.alloc(size);
  Buffer.from([0x00, 0x00, 0x00, 0x18]).copy(buf, 0);
  buf.write('ftyp', 4, 'latin1');
  buf.write('isom', 8, 'latin1');
  buf.write('avc1', size - 8, 'latin1');
  return buf;
}

test('accepts valid jpeg', async () => {
  const { app, db, config } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/media/images')
    .set('X-BSLR-Admin', '1')
    .field('alt', '测试图片')
    .attach('file', JPEG, { filename: 'a.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 201);
  assert.match(res.body.data.url, /^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
  assert.equal(res.body.data.originalName, 'a.jpg');
  assert.equal(res.body.data.alt, '测试图片');
  // 文件真实落盘
  const rel = res.body.data.url.replace('/uploads/', '');
  assert.ok(fs.existsSync(require('node:path').join(config.uploadDir, rel)));
  // media 行存在
  const row = db.prepare('SELECT * FROM media WHERE url = ?').get(res.body.data.url);
  assert.ok(row);
  assert.equal(row.kind, 'image');
});

test('rejects exe renamed to jpg', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const exe = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.alloc(500, 0x90)]);
  const res = await agent.post('/api/admin/media/images')
    .set('X-BSLR-Admin', '1')
    .attach('file', exe, { filename: 'evil.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 415);
  assert.equal(res.body.error.code, 'UNSUPPORTED_FILE_TYPE');
});

test('rejects image over 5MB with 413', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const big = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024 + 1, 0x61)]);
  const res = await agent.post('/api/admin/media/images')
    .set('X-BSLR-Admin', '1')
    .attach('file', big, { filename: 'big.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 413);
  assert.equal(res.body.error.code, 'FILE_TOO_LARGE');
});

test('accepts h264 mp4', async () => {
  const { app, db } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/media/videos')
    .set('X-BSLR-Admin', '1')
    .attach('file', h264Mp4(4096), { filename: 'clip.mp4', contentType: 'video/mp4' });
  assert.equal(res.status, 201);
  assert.match(res.body.data.url, /^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.mp4$/);
  const row = db.prepare('SELECT * FROM media WHERE url = ?').get(res.body.data.url);
  assert.equal(row.kind, 'video');
  assert.equal(row.mime, 'video/mp4');
});

test('rejects mp4 over 50MB with clear message', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const big = h264Mp4(50 * 1024 * 1024 + 1);
  const res = await agent.post('/api/admin/media/videos')
    .set('X-BSLR-Admin', '1')
    .attach('file', big, { filename: 'big.mp4', contentType: 'video/mp4' });
  assert.equal(res.status, 413);
  assert.equal(res.body.error.code, 'FILE_TOO_LARGE');
  assert.ok(res.body.error.message.includes('50MB'), `message 应写明 50MB 上限：${res.body.error.message}`);
});

test('rejects mp4 without avc1', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const buf = Buffer.alloc(1024);
  Buffer.from([0x00, 0x00, 0x00, 0x18]).copy(buf, 0);
  buf.write('ftyp', 4, 'latin1');
  buf.write('isom', 8, 'latin1');
  buf.write('hvc1', 1000, 'latin1'); // H.265
  const res = await agent.post('/api/admin/media/videos')
    .set('X-BSLR-Admin', '1')
    .attach('file', buf, { filename: 'h265.mp4', contentType: 'video/mp4' });
  assert.equal(res.status, 415);
  assert.equal(res.body.error.code, 'UNSUPPORTED_FILE_TYPE');
});

test('rejects non mp4 video extension', async () => {
  const { app } = makeApp();
  const agent = request.agent(app);
  await login(agent, 'editor');
  const res = await agent.post('/api/admin/media/videos')
    .set('X-BSLR-Admin', '1')
    .attach('file', h264Mp4(512), { filename: 'clip.mov', contentType: 'video/quicktime' });
  assert.equal(res.status, 415);
  assert.equal(res.body.error.code, 'UNSUPPORTED_FILE_TYPE');
});

test('original filename cannot escape upload dir', async () => {
  const { app, config } = makeApp();
  const path = require('node:path');
  const agent = request.agent(app);
  await login(agent, 'editor');
  const parent = path.resolve(config.uploadDir, '..');
  const before = walkAbs(parent);
  const res = await agent.post('/api/admin/media/images')
    .set('X-BSLR-Admin', '1')
    .attach('file', JPEG, { filename: '../../evil.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 201);
  // 落在 UPLOAD_DIR/YYYY/MM/uuid.jpg
  const rel = res.body.data.url.replace('/uploads/', '');
  assert.match(rel, /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
  assert.ok(fs.existsSync(path.join(config.uploadDir, rel)));
  // UPLOAD_DIR 父目录之下、UPLOAD_DIR 之外无新文件（排除并行测试进程创建的 bslr-upload-* 临时目录）
  const after = walkAbs(parent);
  const newOutside = after.filter((p) =>
    !before.includes(p) &&
    !p.startsWith(path.resolve(config.uploadDir) + path.sep) &&
    !p.includes(path.sep + 'bslr-upload-'));
  assert.equal(newOutside.length, 0, `UPLOAD_DIR 外出现新文件：${newOutside.join(', ')}`);
});

test('client rule rejects oversized video', () => {
  const msg = checkClientFile({ name: 'a.mp4', size: 52428801, type: 'video/mp4' }, 'video');
  assert.ok(msg, '应返回错误信息');
  assert.ok(msg.includes('50MB'));
  // 正常文件返回 null
  assert.equal(checkClientFile({ name: 'a.mp4', size: 1024, type: 'video/mp4' }, 'video'), null);
  assert.equal(checkClientFile({ name: 'a.jpg', size: 1024, type: 'image/jpeg' }, 'image'), null);
  assert.ok(checkClientFile({ name: 'a.gif', size: 1024, type: 'image/gif' }, 'image'));
});

test('client rule rejects mp4 with non video/mp4 mime', () => {
  // .mov 改后缀成 .mp4：扩展名过、MIME 不过
  const msg = checkClientFile({ name: 'evil.mov.mp4', size: 1024, type: 'video/quicktime' }, 'video');
  assert.ok(msg, 'MIME 不在白名单应报错');
  assert.ok(msg.includes('video/mp4'), `错误信息应指明支持的类型：${msg}`);
});

test('client rule rejects jpg with non image mime', () => {
  const msg = checkClientFile({ name: 'evil.exe.jpg', size: 1024, type: 'application/octet-stream' }, 'image');
  assert.ok(msg, 'MIME 不在白名单应报错');
  assert.ok(msg.includes('image/'), `错误信息应指明支持的类型：${msg}`);
  // 浏览器未提供 type 时跳过 MIME 检查，交给服务端完整校验
  assert.equal(checkClientFile({ name: 'a.jpg', size: 1024, type: '' }, 'image'), null);
  assert.equal(checkClientFile({ name: 'a.jpg', size: 1024 }, 'image'), null);
});

// ---- 工具 ----
function walkAbs(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const abs = require('node:path').join(dir, name);
    out.push(abs);
    if (fs.statSync(abs).isDirectory()) out.push(...walkAbs(abs));
  }
  return out;
}
