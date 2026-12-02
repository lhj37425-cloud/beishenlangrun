'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const v = require('../lib/validate');

test('slug rejects uppercase and path chars', () => {
  const s = v.slug();
  assert.equal(s.validate('zheng-yi').ok, true);
  assert.equal(s.validate('Zheng-Yi').ok, false);
  assert.equal(s.validate('../evil').ok, false);
  assert.equal(s.validate('a/b').ok, false);
  assert.equal(s.validate('').ok, false);
  assert.equal(s.validate('-abc').ok, false);
});

test('mediaUrl rejects external and traversal urls', () => {
  const img = v.mediaUrl('image');
  assert.equal(img.validate('http://x/a.jpg').ok, false);
  assert.equal(img.validate('javascript:alert(1)').ok, false);
  assert.equal(img.validate('assets/img/../x.jpg').ok, false);
  assert.equal(img.validate('/uploads/../../etc/passwd').ok, false);
  // 合法形态
  assert.equal(img.validate('assets/img/team/a.jpg').ok, true);
  assert.equal(img.validate('/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.jpg').ok, true);
  const vid = v.mediaUrl('video');
  assert.equal(vid.validate('/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.mp4').ok, true);
  assert.equal(vid.validate('assets/img/courses/a.jpg').ok, false);
  assert.equal(img.validate('/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.mp4').ok, false);
});

test('strList enforces limits', () => {
  const l = v.strList(3, 10);
  assert.deepEqual(l.validate(undefined).value, []);
  assert.equal(l.validate(['a', 'b', 'c']).ok, true);
  assert.equal(l.validate(['a', 'b', 'c', 'd']).ok, false); // 超 3 项
  assert.equal(l.validate(['01234567890']).ok, false); // 超 10 字
  assert.equal(l.validate(['x', 42]).ok, false); // 非字符串
});

test('date requires YYYY-MM-DD', () => {
  const d = v.date();
  assert.equal(d.validate('2026-11-12').ok, true);
  assert.equal(d.validate('2026-11-12T00:00:00Z').ok, false);
  assert.equal(d.validate('2026-1-12').ok, false);
  assert.equal(d.validate('2026-13-01').ok, false); // 月份不合法
  assert.equal(d.validate('not-a-date').ok, false);
});
