'use strict';
const express = require('express');

/** 前台可见条件（唯一口径）。 */
function publicWhere() {
  return 'is_published = 1 AND deleted_at IS NULL';
}

function parseJson(s) {
  if (s == null) return [];
  try { return JSON.parse(s); } catch { return []; }
}

/**
 * 组装网站数据（字段与原 assets/data/*.js 完全一致，design.md 5.7）。
 */
function buildSiteData(db) {
  const where = publicWhere();

  const team = db.prepare(`SELECT * FROM teachers WHERE ${where} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map((r) => ({
      id: r.slug,
      name: r.name,
      role: r.role,
      tagline: r.tagline,
      highlights: parseJson(r.highlights_json),
      bio: parseJson(r.bio_json),
      experience: parseJson(r.experience_json),
      photo: r.photo_url,
      featured: !!r.is_featured,
      order: r.sort_order
    }));

  const news = db.prepare(`SELECT * FROM news WHERE ${where} ORDER BY is_pinned DESC, publish_date DESC, id DESC`)
    .all()
    .map((r) => ({
      id: r.slug,
      title: r.title,
      date: r.publish_date,
      category: r.category,
      cover: r.cover_url,
      summary: r.summary,
      body: parseJson(r.body_json),
      gallery: parseJson(r.gallery_json),
      pinned: !!r.is_pinned
    }));

  const courses = db.prepare(`SELECT * FROM courses WHERE ${where} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map((r) => {
      const teacherIds = db.prepare(
        `SELECT t.slug FROM course_teachers ct
         JOIN teachers t ON t.id = ct.teacher_id
         WHERE ct.course_id = ? AND t.is_published = 1 AND t.deleted_at IS NULL
         ORDER BY ct.position`
      ).all(r.id).map((x) => x.slug);
      const clips = db.prepare(
        `SELECT v.title, v.cover_url, v.file_url, v.duration_sec FROM course_videos cv
         JOIN videos v ON v.id = cv.video_id
         WHERE cv.course_id = ? AND v.is_published = 1 AND v.deleted_at IS NULL AND v.file_url IS NOT NULL
         ORDER BY cv.position`
      ).all(r.id).map((c) => ({
        title: c.title,
        cover: c.cover_url,
        src: c.file_url,
        duration: c.duration_sec == null ? 0 : c.duration_sec
      }));
      return {
        id: r.slug,
        name: r.name,
        category: r.category,
        cover: r.cover_url,
        summary: r.summary,
        intro: r.intro,
        audience: r.audience,
        teacherIds,
        facts: parseJson(r.facts_json),
        outline: parseJson(r.outline_json),
        outcomes: parseJson(r.outcomes_json),
        clips,
        order: r.sort_order
      };
    });

  const cases = db.prepare(`SELECT * FROM cases WHERE ${where} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map((r) => ({
      id: r.slug,
      no: r.case_no,
      industry: r.industry,
      title: r.title,
      summary: r.summary,
      image: r.image_url,
      problem: r.problem,
      steps: parseJson(r.steps_json),
      people: r.people,
      deliverables: parseJson(r.deliverables_json),
      highlight: r.highlight,
      evaluation: r.evaluation,
      featured: !!r.is_featured,
      order: r.sort_order
    }));

  return { team, news, courses, cases };
}

module.exports = function publicRoutes(db) {
  const router = express.Router();

  const jsonData = (req, res) => {
    res.json(buildSiteData(db));
  };
  router.get('/site-data.json', jsonData);

  router.get('/site-data.js', (req, res) => {
    const json = JSON.stringify(buildSiteData(db)).replace(/</g, '\\u003c');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`window.BSLR_DATA = ${json};\n`);
  });

  return router;
};

module.exports.buildSiteData = buildSiteData;
module.exports.publicWhere = publicWhere;
