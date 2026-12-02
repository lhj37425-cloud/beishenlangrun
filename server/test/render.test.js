'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RENDER_SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'js', 'render.js'), 'utf8');

/** 在隔离环境中加载 render.js，取出 BSLR_RENDER 导出。 */
function loadRender(data) {
  const ctx = { window: { BSLR_DATA: data || {} }, document: { body: null } };
  vm.runInNewContext(RENDER_SRC, ctx, { filename: 'render.js' });
  return ctx.window.BSLR_RENDER;
}

test('news body renders blocks in order', () => {
  const R = loadRender({});
  const html = R.newsBodyHtml([
    { type: 'text', text: '第一段' },
    { type: 'image', src: '/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.jpg', caption: '图一' },
    { type: 'text', text: '第二段' }
  ]);
  const p1 = html.indexOf('第一段');
  const img = html.indexOf('<img src="/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.jpg"');
  const p2 = html.indexOf('第二段');
  assert.ok(p1 >= 0 && img > p1 && p2 > img, `图文应按顺序：${html}`);
  assert.ok(html.startsWith('<p>第一段</p>'));
});

test('news body escapes html', () => {
  const R = loadRender({});
  const html = R.newsBodyHtml([{ type: 'text', text: '<img src=x onerror=alert(1)>' }]);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('text block newlines become paragraphs', () => {
  const R = loadRender({});
  const html = R.newsBodyHtml([{ type: 'text', text: '段落一\n\n段落二\n段落三' }]);
  assert.equal(html, '<p>段落一</p><p>段落二</p><p>段落三</p>');
});

test('image caption rendered as figcaption', () => {
  const R = loadRender({});
  const html = R.newsBodyHtml([{ type: 'image', src: 'assets/img/news/a.jpg', caption: '图片说明' }]);
  assert.ok(html.includes('<figcaption>图片说明</figcaption>'));
  // 无 caption 时不输出 figcaption
  const html2 = R.newsBodyHtml([{ type: 'image', src: 'assets/img/news/a.jpg', caption: '' }]);
  assert.ok(!html2.includes('figcaption'));
});

test('clips render html5 video with poster', () => {
  const R = loadRender({});
  const html = R.clipsHtml([
    { title: '片段一', cover: 'assets/img/courses/c1.jpg', src: '/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.mp4', duration: 30 }
  ]);
  assert.ok(html.includes('<video controls playsinline preload="none" poster="assets/img/courses/c1.jpg" src="/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.mp4">'));
  assert.ok(html.includes('<p class="card__title">片段一</p>'));
  // 空数组整段不输出
  assert.equal(R.clipsHtml([]), '');
  assert.equal(R.clipsHtml(undefined), '');
  // 旧「暂未上线」提示行删除
  assert.ok(!html.includes('暂未上线'));
});

test('sortNews puts pinned first', () => {
  const R = loadRender({});
  const news = [
    { id: 'a', date: '2026-11-15', pinned: false },
    { id: 'b', date: '2026-10-01', pinned: true },
    { id: 'c', date: '2026-11-01', pinned: false }
  ];
  const sorted = news.slice().sort(R.sortNews);
  assert.deepEqual(sorted.map((n) => n.id), ['b', 'a', 'c']);
  // 无置顶时按日期倒序
  const noPin = [
    { id: 'a', date: '2026-11-15', pinned: false },
    { id: 'c', date: '2026-11-01', pinned: false }
  ];
  assert.deepEqual(noPin.sort(R.sortNews).map((n) => n.id), ['a', 'c']);
});
