'use strict';
const { mediaUrl } = require('./validate');
const { ValidationError } = require('./errors');

const MAX_BLOCKS = 200;

/**
 * 新闻正文块归一化（design.md 3.4）：
 * 数组 ≤200 项；type 仅 text|image；只保留声明的键，其他键丢弃；
 * 不接受 HTML（存原文，前台渲染时 esc()）。
 */
function normalizeBlocks(input) {
  if (!Array.isArray(input)) throw new ValidationError({ body: '正文必须是块数组' });
  if (input.length === 0) throw new ValidationError({ body: '正文至少 1 个块' });
  if (input.length > MAX_BLOCKS) throw new ValidationError({ body: `正文最多 ${MAX_BLOCKS} 个块` });
  const out = [];
  for (const item of input) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new ValidationError({ body: '正文块格式不正确' });
    }
    if (item.type === 'text') {
      if (typeof item.text !== 'string' || item.text.includes('\u0000')) {
        throw new ValidationError({ body: '文字块内容必须是字符串' });
      }
      const text = item.text.trim();
      if (text.length < 1 || text.length > 5000) throw new ValidationError({ body: '文字块长度需在 1–5000 之间' });
      out.push({ type: 'text', text });
    } else if (item.type === 'image') {
      const r = mediaUrl('image').validate(item.src);
      if (!r.ok) throw new ValidationError({ body: `图片块地址不合法：${r.msg}` });
      let caption = '';
      if (item.caption !== undefined && item.caption !== null) {
        if (typeof item.caption !== 'string' || item.caption.includes('\u0000')) {
          throw new ValidationError({ body: '图片说明必须是字符串' });
        }
        caption = item.caption.trim();
        if (caption.length > 200) throw new ValidationError({ body: '图片说明最长 200 字' });
      }
      out.push({ type: 'image', src: r.value, caption });
    } else {
      throw new ValidationError({ body: `不支持的块类型：${String(item.type)}` });
    }
  }
  return out;
}

module.exports = { normalizeBlocks, MAX_BLOCKS };
