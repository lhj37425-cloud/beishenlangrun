'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeBlocks } = require('../lib/blocks');

test('keeps order of text and image blocks', () => {
  const blocks = normalizeBlocks([
    { type: 'text', text: '第一段' },
    { type: 'image', src: '/uploads/2026/12/01234567-89ab-cdef-0123-456789abcdef.jpg', caption: '图一' },
    { type: 'text', text: '第二段' }
  ]);
  assert.deepEqual(blocks.map((b) => b.type), ['text', 'image', 'text']);
});

test('drops unknown keys', () => {
  const blocks = normalizeBlocks([
    { type: 'text', text: '一段', evil: '<script>', onclick: 'x()' },
    { type: 'image', src: 'assets/img/news/a.jpg', caption: 'c', id: 99, foo: 'bar' }
  ]);
  assert.deepEqual(Object.keys(blocks[0]).sort(), ['text', 'type']);
  assert.deepEqual(Object.keys(blocks[1]).sort(), ['caption', 'src', 'type']);
});

test('rejects unknown block type', () => {
  assert.throws(() => normalizeBlocks([{ type: 'video', src: 'x.mp4' }]));
  assert.throws(() => normalizeBlocks([{ type: 'html', html: '<b>x</b>' }]));
});

test('rejects image block with invalid src', () => {
  assert.throws(() => normalizeBlocks([{ type: 'image', src: 'http://evil.com/a.jpg' }]));
  assert.throws(() => normalizeBlocks([{ type: 'image', src: '/uploads/../etc/passwd' }]));
  assert.throws(() => normalizeBlocks([{ type: 'image' }]));
});

test('stores html as plain text', () => {
  const html = '<script>alert(1)</script>';
  const blocks = normalizeBlocks([{ type: 'text', text: html }]);
  assert.equal(blocks[0].text, html);
  assert.equal(typeof blocks[0].text, 'string');
});
