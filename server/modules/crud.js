'use strict';
const express = require('express');
const { AppError, ValidationError, notFound } = require('../lib/errors');
const { normalizeBlocks } = require('../lib/blocks');
const { writeAudit } = require('../lib/audit');
const { MODULES, SORT_WHITELIST } = require('./defs');
const v = require('../lib/validate');

const GALLERY_MAX = 30;

function nowIso() {
  return new Date().toISOString();
}

/** :id 必须是纯数字，否则 404。 */
function parseId(raw) {
  if (!/^\d+$/.test(String(raw))) throw notFound();
  return Number(raw);
}

const COMMON_COLS = {
  id: 'id',
  sortOrder: 'sort_order',
  isPublished: 'is_published',
  publishedAt: 'published_at',
  createdAt: 'created_at',
  updatedAt: 'updated_at'
};

/** 数据行 → API camelCase 记录（JSON 列已解析）。 */
function rowToApi(def, row) {
  const out = {};
  for (const [k, col] of Object.entries(COMMON_COLS)) out[k] = row[col] === undefined ? null : row[col];
  for (const [camel, f] of Object.entries(def.fields)) {
    if (f.special === 'teacherIds' || f.special === 'videoIds') continue;
    let val = row[f.col];
    if (f.json || f.special === 'body' || f.special === 'gallery') val = val == null ? [] : JSON.parse(val);
    out[camel] = val === undefined ? null : val;
  }
  return out;
}

/** 校验请求字段（含 body 块、gallery、media 存在性、关联 id 存在性）。 */
function validateFields(def, db, body) {
  const value = {};
  const fields = {};
  for (const [camel, f] of Object.entries(def.fields)) {
    const input = body ? body[camel] : undefined;
    if (f.special === 'body') {
      try {
        value.body = normalizeBlocks(input);
      } catch (e) {
        fields.body = e instanceof ValidationError && e.fields ? e.fields.body : '正文不合法';
      }
      continue;
    }
    if (f.special === 'gallery') {
      if (input === undefined || input === null || input === '') {
        value.gallery = [];
        continue;
      }
      if (!Array.isArray(input) || input.length > GALLERY_MAX) {
        fields.gallery = `最多 ${GALLERY_MAX} 张图片`;
        continue;
      }
      const out = [];
      let bad = null;
      for (const item of input) {
        const r = v.mediaUrl('image').validate(item);
        if (!r.ok) { bad = '图片地址不合法'; break; }
        out.push(r.value);
      }
      if (bad) fields.gallery = bad;
      else value.gallery = out;
      continue;
    }
    if (input === undefined || input === null || input === '') {
      if (f.required) { fields[camel] = '必填'; continue; }
      value[camel] = f.default !== undefined ? f.default : null;
      continue;
    }
    const r = f.validator.validate(input);
    if (!r.ok) { fields[camel] = r.msg; continue; }
    value[camel] = r.value;
  }
  if (Object.keys(fields).length) throw new ValidationError(fields);

  // 素材存在性：*Url 字段必须在 media 表中存在且未删除、kind 匹配
  for (const [camel, f] of Object.entries(def.fields)) {
    if (f.mediaKind && value[camel]) {
      const row = db.prepare('SELECT id, kind, deleted_at FROM media WHERE url = ?').get(value[camel]);
      if (!row || row.deleted_at !== null || row.kind !== f.mediaKind) {
        throw new ValidationError({ [camel]: '素材不存在' });
      }
    }
  }
  // 关联 id 存在性（未软删除）
  if (value.teacherIds && value.teacherIds.length) {
    for (const id of value.teacherIds) {
      const r = db.prepare('SELECT id FROM teachers WHERE id = ? AND deleted_at IS NULL').get(id);
      if (!r) throw new ValidationError({ teacherIds: `讲师不存在：${id}` });
    }
  }
  if (value.videoIds && value.videoIds.length) {
    for (const id of value.videoIds) {
      const r = db.prepare('SELECT id FROM videos WHERE id = ? AND deleted_at IS NULL').get(id);
      if (!r) throw new ValidationError({ videoIds: `视频不存在：${id}` });
    }
  }
  return value;
}

/** 校验后的字段 → 列值（json 列 stringify）。 */
function toColumns(def, value) {
  const out = {};
  for (const [camel, f] of Object.entries(def.fields)) {
    if (f.special === 'teacherIds' || f.special === 'videoIds') continue;
    const val = value[camel];
    const asJson = f.json || f.special === 'body' || f.special === 'gallery';
    out[f.col] = asJson ? JSON.stringify(val === null || val === undefined ? [] : val) : (val === undefined ? null : val);
  }
  return out;
}

function titleOf(def, row) {
  return row[def.titleCol] || '';
}

module.exports = function crudRoutes(db) {
  const router = express.Router();

  for (const [moduleName, def] of Object.entries(MODULES)) {
    mountCrud(router, db, moduleName, def);
  }
  return router;
};

function isSlugConflict(e) {
  return e && (e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT_PRIMARYKEY');
}

function mountCrud(router, db, moduleName, def) {
  const base = `/${moduleName}`;

  // ---- 列表 ----
  router.get(base, (req, res, next) => {
    try {
      const q = req.query;
      // 分页
      let page = 1, pageSize = 20;
      if (q.page !== undefined) {
        page = Number(q.page);
        if (!Number.isInteger(page) || page < 1) throw new ValidationError({ page: 'page 必须 ≥ 1' });
      }
      if (q.pageSize !== undefined) {
        pageSize = Number(q.pageSize);
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new ValidationError({ pageSize: 'pageSize 需在 1–100 之间' });
      }
      // 状态
      const status = q.status === undefined ? 'all' : String(q.status);
      if (!['all', 'published', 'offline'].includes(status)) throw new ValidationError({ status: 'status 只能是 all|published|offline' });
      // 排序
      const sortKey = q.sort === undefined ? def.defaultSort : String(q.sort);
      const allowedSorts = ['sortOrder', 'updatedAt'];
      if (moduleName === 'news') allowedSorts.push('publishDate');
      if (!allowedSorts.includes(sortKey)) throw new ValidationError({ sort: `sort 只能是 ${allowedSorts.join('|')}` });
      let order = q.order === undefined ? (moduleName === 'news' ? 'desc' : 'asc') : String(q.order);
      if (order !== 'asc' && order !== 'desc') throw new ValidationError({ order: 'order 只能是 asc|desc' });

      const where = ['deleted_at IS NULL'];
      const params = [];
      if (status === 'published') where.push('is_published = 1');
      if (status === 'offline') where.push('is_published = 0');
      if (q.q !== undefined && q.q !== '') {
        const like = `%${String(q.q).replace(/[\\%_]/g, (c) => '\\' + c)}%`;
        where.push(`${def.titleCol} LIKE ? ESCAPE '\\'`);
        params.push(like);
      }
      if (moduleName === 'news' && q.category !== undefined && q.category !== '') {
        where.push('category = ?');
        params.push(String(q.category));
      }
      const whereSql = where.join(' AND ');
      const total = db.prepare(`SELECT COUNT(*) c FROM ${def.table} WHERE ${whereSql}`).get(...params).c;
      const items = db.prepare(
        `SELECT * FROM ${def.table} WHERE ${whereSql} ORDER BY ${SORT_WHITELIST[sortKey]} ${order.toUpperCase()}, id ${order.toUpperCase()} LIMIT ? OFFSET ?`
      ).all(...params, pageSize, (page - 1) * pageSize);
      res.json({ data: { items: items.map((r) => rowToApi(def, r)), total, page, pageSize } });
    } catch (e) {
      next(e);
    }
  });

  // ---- reorder（须在 /:id 之前注册）----
  router.post(`${base}/reorder`, (req, res, next) => {
    try {
      const ids = req.body && req.body.ids;
      if (!Array.isArray(ids) || ids.length === 0) throw new ValidationError({ ids: 'ids 必须是非空数组' });
      for (const id of ids) {
        if (!Number.isInteger(id) || id < 1) throw new ValidationError({ ids: 'ids 必须是正整数' });
      }
      const row = db.prepare(`SELECT id FROM ${def.table} WHERE deleted_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`)
        .all(...ids);
      if (row.length !== ids.length) throw new ValidationError({ ids: '存在无效或已删除的 id' });
      const run = db.transaction(() => {
        ids.forEach((id, i) => {
          db.prepare(`UPDATE ${def.table} SET sort_order = ?, updated_at = ?, updated_by = ? WHERE id = ?`)
            .run((i + 1) * 10, nowIso(), req.user.id, id);
        });
      });
      run();
      writeAudit(db, { req, action: 'reorder', entity: moduleName, detail: { ids } });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });

  // ---- 单条 ----
  router.get(`${base}/:id`, (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ? AND deleted_at IS NULL`).get(id);
      if (!row) throw notFound();
      const out = rowToApi(def, row);
      if (moduleName === 'courses') {
        out.teacherIds = db.prepare('SELECT teacher_id FROM course_teachers WHERE course_id = ? ORDER BY position').all(id).map((r) => r.teacher_id);
        out.videoIds = db.prepare('SELECT video_id FROM course_videos WHERE course_id = ? ORDER BY position').all(id).map((r) => r.video_id);
      }
      res.json({ data: out });
    } catch (e) {
      next(e);
    }
  });

  // ---- 创建 ----
  router.post(base, (req, res, next) => {
    try {
      const value = validateFields(def, db, req.body);
      const cols = toColumns(def, value);
      cols.created_by = req.user.id;
      cols.updated_by = req.user.id;
      const colNames = Object.keys(cols);
      try {
        const run = db.transaction(() => {
          const info = db.prepare(
            `INSERT INTO ${def.table} (${colNames.join(',')}) VALUES (${colNames.map(() => '?').join(',')})`
          ).run(...colNames.map((c) => cols[c]));
          const id = info.lastInsertRowid;
          if (moduleName === 'courses') rewriteCourseLinks(db, id, value);
          return id;
        });
        const id = run();
        const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
        writeAudit(db, { req, action: 'create', entity: moduleName, entityId: id, detail: { title: titleOf(def, row) } });
        const out = rowToApi(def, row);
        if (moduleName === 'courses') {
          out.teacherIds = db.prepare('SELECT teacher_id FROM course_teachers WHERE course_id = ? ORDER BY position').all(id).map((r) => r.teacher_id);
          out.videoIds = db.prepare('SELECT video_id FROM course_videos WHERE course_id = ? ORDER BY position').all(id).map((r) => r.video_id);
        }
        res.status(201).json({ data: out });
      } catch (e) {
        if (isSlugConflict(e)) throw new AppError(409, 'SLUG_CONFLICT', 'slug 已被占用');
        throw e;
      }
    } catch (e) {
      next(e);
    }
  });

  // ---- 更新（全量，不含 isPublished）----
  router.put(`${base}/:id`, (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const old = db.prepare(`SELECT * FROM ${def.table} WHERE id = ? AND deleted_at IS NULL`).get(id);
      if (!old) throw notFound();
      const value = validateFields(def, db, req.body);
      const cols = toColumns(def, value);
      cols.updated_by = req.user.id;
      cols.updated_at = nowIso();
      const colNames = Object.keys(cols);
      try {
        const run = db.transaction(() => {
          db.prepare(`UPDATE ${def.table} SET ${colNames.map((c) => `${c} = ?`).join(',')} WHERE id = ?`)
            .run(...colNames.map((c) => cols[c]), id);
          if (moduleName === 'courses') rewriteCourseLinks(db, id, value);
        });
        run();
        const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
        writeAudit(db, { req, action: 'update', entity: moduleName, entityId: id, detail: { title: titleOf(def, row) } });
        const out = rowToApi(def, row);
        if (moduleName === 'courses') {
          out.teacherIds = db.prepare('SELECT teacher_id FROM course_teachers WHERE course_id = ? ORDER BY position').all(id).map((r) => r.teacher_id);
          out.videoIds = db.prepare('SELECT video_id FROM course_videos WHERE course_id = ? ORDER BY position').all(id).map((r) => r.video_id);
        }
        res.json({ data: out });
      } catch (e) {
        if (isSlugConflict(e)) throw new AppError(409, 'SLUG_CONFLICT', 'slug 已被占用');
        throw e;
      }
    } catch (e) {
      next(e);
    }
  });

  // ---- 上架 / 下架 ----
  router.post(`${base}/:id/publish`, (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ? AND deleted_at IS NULL`).get(id);
      if (!row) throw notFound();
      if (moduleName === 'videos' && !row.file_url) {
        throw new AppError(422, 'PUBLISH_REQUIREMENT', '请先上传视频文件');
      }
      const now = nowIso();
      db.prepare(`UPDATE ${def.table} SET is_published = 1, published_at = ?, updated_at = ?, updated_by = ? WHERE id = ?`)
        .run(now, now, req.user.id, id);
      writeAudit(db, { req, action: 'publish', entity: moduleName, entityId: id, detail: { title: titleOf(def, row) } });
      const updated = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
      res.json({ data: rowToApi(def, updated) });
    } catch (e) {
      next(e);
    }
  });

  router.post(`${base}/:id/unpublish`, (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ? AND deleted_at IS NULL`).get(id);
      if (!row) throw notFound();
      const now = nowIso();
      db.prepare(`UPDATE ${def.table} SET is_published = 0, updated_at = ?, updated_by = ? WHERE id = ?`)
        .run(now, req.user.id, id);
      writeAudit(db, { req, action: 'unpublish', entity: moduleName, entityId: id, detail: { title: titleOf(def, row) } });
      const updated = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
      res.json({ data: rowToApi(def, updated) });
    } catch (e) {
      next(e);
    }
  });

  // ---- 软删除 ----
  router.delete(`${base}/:id`, (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ? AND deleted_at IS NULL`).get(id);
      if (!row) throw notFound();
      db.prepare(`UPDATE ${def.table} SET deleted_at = ?, is_published = 0, updated_at = ?, updated_by = ? WHERE id = ?`)
        .run(nowIso(), nowIso(), req.user.id, id);
      writeAudit(db, { req, action: 'delete', entity: moduleName, entityId: id, detail: { title: titleOf(def, row) } });
      res.status(204).end();
    } catch (e) {
      next(e);
    }
  });
}

/** 重写课程关联表（在事务内调用）。 */
function rewriteCourseLinks(db, courseId, value) {
  db.prepare('DELETE FROM course_teachers WHERE course_id = ?').run(courseId);
  db.prepare('DELETE FROM course_videos WHERE course_id = ?').run(courseId);
  (value.teacherIds || []).forEach((tid, i) => {
    db.prepare('INSERT INTO course_teachers (course_id, teacher_id, position) VALUES (?,?,?)').run(courseId, tid, i);
  });
  (value.videoIds || []).forEach((vid, i) => {
    db.prepare('INSERT INTO course_videos (course_id, video_id, position) VALUES (?,?,?)').run(courseId, vid, i);
  });
}
