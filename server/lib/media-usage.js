'use strict';

/**
 * 扫描素材引用（design.md 3.5）：含已下架、不含已软删除的内容。
 * body/gallery 用 LIKE 预筛后 JSON 精确确认。
 * 返回 [{module, id, title}]。
 */
function findMediaUsages(db, url) {
  const usages = [];
  const like = `%${url}%`;

  const scan = (table, titleCol, col, module, mode) => {
    let rows;
    if (mode === 'body') {
      // 正文块数组：LIKE 预筛后逐块精确确认
      rows = db.prepare(
        `SELECT id, ${titleCol} t, ${col} v FROM ${table} WHERE deleted_at IS NULL AND ${col} LIKE ?`
      ).all(like);
      rows = rows.filter((r) => {
        try {
          const blocks = JSON.parse(r.v);
          return Array.isArray(blocks) && blocks.some((b) => b && b.type === 'image' && b.src === url);
        } catch {
          return false;
        }
      });
    } else if (mode === 'urls') {
      // URL 字符串数组
      rows = db.prepare(
        `SELECT id, ${titleCol} t, ${col} v FROM ${table} WHERE deleted_at IS NULL AND ${col} LIKE ?`
      ).all(like);
      rows = rows.filter((r) => {
        try {
          return JSON.parse(r.v).includes(url);
        } catch {
          return false;
        }
      });
    } else {
      rows = db.prepare(
        `SELECT id, ${titleCol} t FROM ${table} WHERE deleted_at IS NULL AND ${col} = ?`
      ).all(url);
    }
    for (const r of rows) usages.push({ module, id: r.id, title: r.t || '' });
  };

  scan('teachers', 'name', 'photo_url', 'teachers', null);
  scan('news', 'title', 'cover_url', 'news', null);
  scan('news', 'title', 'body_json', 'news', 'body');
  scan('news', 'title', 'gallery_json', 'news', 'urls');
  scan('videos', 'title', 'cover_url', 'videos', null);
  scan('videos', 'title', 'file_url', 'videos', null);
  scan('courses', 'name', 'cover_url', 'courses', null);
  scan('cases', 'title', 'image_url', 'cases', null);

  return usages;
}

module.exports = { findMediaUsages };
