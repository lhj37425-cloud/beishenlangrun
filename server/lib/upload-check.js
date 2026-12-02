'use strict';
const fs = require('node:fs');
const path = require('node:path');

const RULES = require('../admin-ui/assets/upload-rules');

/** 读取文件头判断真实类型；视频另需 H.264（avc1/avc3）标记。 */
function checkMagic(filePath, kind) {
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch {
    return { ok: false, msg: '无法读取上传的文件' };
  }
  if (kind === 'image') {
    if (buf.length < 12) return { ok: false, msg: '文件内容不是有效的图片' };
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
    const isWebp = buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
    if (isJpeg || isPng || isWebp) return { ok: true };
    return { ok: false, msg: '文件内容不是有效的图片' };
  }
  if (kind === 'video') {
    if (buf.length < 16) return { ok: false, msg: '文件内容不是有效的 MP4 文件' };
    if (buf.slice(4, 8).toString('latin1') !== 'ftyp') {
      return { ok: false, msg: '文件内容不是有效的 MP4 文件' };
    }
    if (buf.indexOf('avc1') < 0 && buf.indexOf('avc3') < 0) {
      return { ok: false, msg: '仅支持 H.264 编码的 MP4' };
    }
    return { ok: true };
  }
  return { ok: false, msg: '未知的类型' };
}

/** path.resolve 后必须仍在 base 内，否则抛错（防路径穿越）。 */
function safeJoin(base, rel) {
  const abs = path.resolve(base, rel);
  const baseAbs = path.resolve(base) + path.sep;
  if (abs !== path.resolve(base) && !abs.startsWith(baseAbs)) {
    throw new Error(`路径越界：${rel}`);
  }
  return abs;
}

/** 规范扩展名：jpeg → jpg。 */
function canonicalExt(ext) {
  return ext === '.jpeg' ? '.jpg' : ext;
}

function extOf(name) {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

module.exports = { checkMagic, safeJoin, canonicalExt, extOf, RULES };
