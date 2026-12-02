'use strict';
const express = require('express');
const multer = require('multer');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { AppError, ValidationError, notFound } = require('../lib/errors');
const { writeAudit } = require('../lib/audit');
const { checkMagic, safeJoin, canonicalExt, extOf, RULES } = require('../lib/upload-check');
const { findMediaUsages } = require('../lib/media-usage');

const MIME_WHITELIST = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4']
};

function nowIso() {
  return new Date().toISOString();
}

function parseId(raw) {
  if (!/^\d+$/.test(String(raw))) throw notFound();
  return Number(raw);
}

/** 上传件相对路径：YYYY/MM/<uuid>.<规范扩展名>。 */
function relPathFor(uuid, ext) {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}/${uuid}${canonicalExt(ext)}`;
}

/** 展示用原文件名：basename + 去掉非法字符与控制字符、截 200 字。 */
function cleanOriginalName(name) {
  const base = path.basename(String(name || ''));
  const cleaned = base.replace(/[\\/:*?"<>|]/g, '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned.slice(0, 200);
}

function mediaPublic(row) {
  return {
    id: row.id,
    kind: row.kind,
    url: row.url,
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    alt: row.alt,
    createdAt: row.created_at
  };
}

function makeUploader(kind, uploadDir) {
  const tmpDir = path.join(uploadDir, '.tmp');
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(tmpDir, { recursive: true });
      cb(null, tmpDir);
    },
    filename: (req, file, cb) => {
      cb(null, crypto.randomUUID()); // 不使用原文件名
    }
  });
  const maxBytes = kind === 'video' ? RULES.VIDEO_MAX_BYTES : RULES.IMAGE_MAX_BYTES;
  const label = kind === 'video' ? '视频' : '图片';
  const upload = multer({
    storage,
    limits: { fileSize: maxBytes, files: 1, fields: 5 },
    fileFilter: (req, file, cb) => {
      const ext = extOf(file.originalname || '');
      const exts = kind === 'video' ? RULES.VIDEO_EXTS : RULES.IMAGE_EXTS;
      const mimes = MIME_WHITELIST[kind];
      const mime = String(file.mimetype || '').toLowerCase();
      if (!exts.includes(ext) || !mimes.includes(mime)) {
        const err = new Error(`${label}仅支持 ${exts.join(' / ')} 格式`);
        err.bslrStatus = 415;
        err.bslrCode = 'UNSUPPORTED_FILE_TYPE';
        return cb(err);
      }
      cb(null, true);
    }
  });
  // 包一层：映射 multer 错误
  return (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (!err) return next();
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: { code: 'FILE_TOO_LARGE', message: `${label}文件超过 ${maxBytes / (1024 * 1024)}MB 上限` }
        });
      }
      if (err.bslrStatus) {
        return res.status(err.bslrStatus).json({ error: { code: err.bslrCode, message: err.message } });
      }
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: '上传请求不合法' } });
    });
  };
}

module.exports = function mediaRoutes(db, config) {
  const router = express.Router();
  const uploadDir = config.uploadDir;

  // ---- 列表 ----
  router.get('/', (req, res, next) => {
    try {
      const kind = String(req.query.kind || '');
      if (!['image', 'video'].includes(kind)) {
        throw new ValidationError({ kind: 'kind 必须是 image 或 video' });
      }
      let page = 1, pageSize = 20;
      if (req.query.page !== undefined) {
        page = Number(req.query.page);
        if (!Number.isInteger(page) || page < 1) throw new ValidationError({ page: 'page 必须 ≥ 1' });
      }
      if (req.query.pageSize !== undefined) {
        pageSize = Number(req.query.pageSize);
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new ValidationError({ pageSize: 'pageSize 需在 1–100 之间' });
      }
      const where = ['kind = ?', 'deleted_at IS NULL'];
      const params = [kind];
      if (req.query.q !== undefined && req.query.q !== '') {
        const like = `%${String(req.query.q).replace(/[\\%_]/g, (c) => '\\' + c)}%`;
        where.push("(original_name LIKE ? ESCAPE '\\' OR alt LIKE ? ESCAPE '\\')");
        params.push(like, like);
      }
      const whereSql = where.join(' AND ');
      const total = db.prepare(`SELECT COUNT(*) c FROM media WHERE ${whereSql}`).get(...params).c;
      const items = db.prepare(
        `SELECT * FROM media WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`
      ).all(...params, pageSize, (page - 1) * pageSize);
      res.json({ data: { items: items.map(mediaPublic), total, page, pageSize } });
    } catch (e) {
      next(e);
    }
  });

  // ---- 上传（图片 / 视频）----
  for (const kind of ['images', 'videos']) {
    const type = kind === 'videos' ? 'video' : 'image';
    const handler = makeUploader(type, uploadDir);
    router.post(`/${kind}`, handler, (req, res, next) => {
      const tmpPath = req.file ? req.file.path : null;
      try {
        if (!req.file) throw new ValidationError({ file: '缺少文件' });
        const magic = checkMagic(tmpPath, type);
        if (!magic.ok) {
          throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', magic.msg);
        }
        const ext = extOf(req.file.originalname);
        const uuid = crypto.randomUUID();
        const rel = relPathFor(uuid, ext);
        const destAbs = safeJoin(uploadDir, rel);
        fs.mkdirSync(path.dirname(destAbs), { recursive: true });
        fs.renameSync(tmpPath, destAbs);
        const url = `/uploads/${rel}`;
        const mime = type === 'video' ? 'video/mp4'
          : (canonicalExt(ext) === '.png' ? 'image/png' : (canonicalExt(ext) === '.webp' ? 'image/webp' : 'image/jpeg'));
        const info = db.prepare(
          `INSERT INTO media (kind, storage, url, rel_path, original_name, mime, size_bytes, alt, created_by)
           VALUES (?,?,?,?,?,?,?,?,?)`
        ).run(
          type, 'upload', url, rel, cleanOriginalName(req.file.originalname), mime,
          fs.statSync(destAbs).size, typeof req.body.alt === 'string' ? req.body.alt.trim().slice(0, 200) : '',
          req.user.id
        );
        writeAudit(db, { req, action: 'upload', entity: 'media', entityId: info.lastInsertRowid, detail: { kind: type, url } });
        const row = db.prepare('SELECT * FROM media WHERE id = ?').get(info.lastInsertRowid);
        res.status(201).json({ data: mediaPublic(row) });
      } catch (e) {
        next(e);
      } finally {
        if (tmpPath) { try { fs.rmSync(tmpPath, { force: true }); } catch { /* 忽略 */ } }
      }
    });
  }

  // ---- 修改 alt ----
  router.patch('/:id', (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare('SELECT * FROM media WHERE id = ? AND deleted_at IS NULL').get(id);
      if (!row) throw notFound();
      if (typeof req.body.alt !== 'string' || req.body.alt.includes('\u0000') || req.body.alt.trim().length > 200) {
        throw new ValidationError({ alt: 'alt 必须是最长 200 字的字符串' });
      }
      db.prepare('UPDATE media SET alt = ? WHERE id = ?').run(req.body.alt.trim(), id);
      writeAudit(db, { req, action: 'update', entity: 'media', entityId: id, detail: { url: row.url } });
      const updated = db.prepare('SELECT * FROM media WHERE id = ?').get(id);
      res.json({ data: mediaPublic(updated) });
    } catch (e) {
      next(e);
    }
  });

  // ---- 引用查询 ----
  router.get('/:id/usages', (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare('SELECT * FROM media WHERE id = ? AND deleted_at IS NULL').get(id);
      if (!row) throw notFound();
      res.json({ data: findMediaUsages(db, row.url) });
    } catch (e) {
      next(e);
    }
  });

  // ---- 删除（软删除；被引用则 409）----
  router.delete('/:id', (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare('SELECT * FROM media WHERE id = ? AND deleted_at IS NULL').get(id);
      if (!row) throw notFound();
      const usages = findMediaUsages(db, row.url);
      if (usages.length > 0) {
        throw new AppError(409, 'MEDIA_IN_USE', '素材正在被使用，不能删除', { usages });
      }
      db.prepare('UPDATE media SET deleted_at = ? WHERE id = ?').run(nowIso(), id);
      writeAudit(db, { req, action: 'delete', entity: 'media', entityId: id, detail: { url: row.url } });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  return router;
};
