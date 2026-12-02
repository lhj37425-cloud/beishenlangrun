'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { normalizeBlocks } = require('../lib/blocks');

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp'
};

/** 用 vm 读取 assets/data/*.js 的 window.BSLR_DATA（不 require、不执行其他代码）。 */
function readDataFile(file) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  return sandbox.window.BSLR_DATA;
}

function nowIso() {
  return new Date().toISOString();
}

/**
 * 种子导入（幂等）：五表全空才导入，整体一个事务。
 * 返回 {skipped:true} 或 {skipped:false, counts:{...}}。
 */
function seed(db, opts = {}) {
  const repoRoot = opts.repoRoot || process.cwd();
  const counts = {
    teachers: db.prepare('SELECT COUNT(*) c FROM teachers').get().c,
    news: db.prepare('SELECT COUNT(*) c FROM news').get().c,
    videos: db.prepare('SELECT COUNT(*) c FROM videos').get().c,
    courses: db.prepare('SELECT COUNT(*) c FROM courses').get().c,
    cases: db.prepare('SELECT COUNT(*) c FROM cases').get().c
  };
  if (Object.values(counts).some((c) => c > 0)) {
    console.log('已有数据，跳过种子导入。');
    return { skipped: true };
  }

  const dataDir = path.join(repoRoot, 'assets', 'data');
  const team = readDataFile(path.join(dataDir, 'team.js')).team || [];
  const news = readDataFile(path.join(dataDir, 'news.js')).news || [];
  const courses = readDataFile(path.join(dataDir, 'courses.js')).courses || [];
  const cases = readDataFile(path.join(dataDir, 'cases.js')).cases || [];

  const staticImages = new Set(); // 所有出现过的 assets/img/... 路径
  const collect = (u) => { if (typeof u === 'string' && u.startsWith('assets/img/')) staticImages.add(u); };

  const out = { teachers: 0, news: 0, videos: 0, courses: 0, cases: 0, media: 0 };
  const run = db.transaction(() => {
    const NOW = nowIso();
    const insertTeacher = db.prepare(
      `INSERT INTO teachers (slug, name, role, tagline, highlights_json, bio_json, experience_json,
        photo_url, is_featured, sort_order, is_published, published_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?,?)`
    );
    for (const t of team) {
      collect(t.photo);
      insertTeacher.run(
        t.id, t.name, t.role || '', t.tagline || '',
        JSON.stringify(t.highlights || []), JSON.stringify(t.bio || []), JSON.stringify(t.experience || []),
        t.photo, t.featured ? 1 : 0, t.order == null ? 100 : t.order, NOW, NOW, NOW
      );
      out.teachers++;
    }

    const insertNews = db.prepare(
      `INSERT INTO news (slug, title, category, cover_url, summary, body_json, gallery_json,
        publish_date, is_pinned, sort_order, is_published, published_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,0,100,1,?,?,?)`
    );
    for (const n of news) {
      collect(n.cover);
      for (const g of n.gallery || []) collect(g);
      for (const b of (n.body || [])) if (b.type === 'image') collect(b.src);
      insertNews.run(
        n.id, n.title, n.category || '', n.cover, n.summary || '',
        JSON.stringify(normalizeBlocks(n.body || [])), JSON.stringify(n.gallery || []),
        n.date, NOW, NOW, NOW
      );
      out.news++;
    }

    const insertVideoDraft = db.prepare(
      `INSERT INTO videos (title, intro, cover_url, file_url, duration_sec, sort_order,
        is_published, published_at, created_at, updated_at)
       VALUES (?,?,?,NULL,NULL,100,0,NULL,?,?)`
    );
    const insertCourseVideo = db.prepare(
      'INSERT INTO course_videos (course_id, video_id, position) VALUES (?,?,?)'
    );

    const insertCase = db.prepare(
      `INSERT INTO cases (slug, case_no, industry, title, summary, problem, people, highlight, evaluation,
        image_url, steps_json, deliverables_json, is_featured, sort_order, is_published, published_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)`
    );
    for (const c of cases) {
      collect(c.image);
      insertCase.run(
        c.id, c.no || '', c.industry || '', c.title, c.summary || '', c.problem || '', c.people || '',
        c.highlight || '', c.evaluation || '', c.image,
        JSON.stringify(c.steps || []), JSON.stringify(c.deliverables || []),
        c.featured ? 1 : 0, c.order == null ? 100 : c.order, NOW, NOW, NOW
      );
      out.cases++;
    }

    const insertCourse = db.prepare(
      `INSERT INTO courses (slug, name, category, cover_url, summary, intro, audience,
        facts_json, outline_json, outcomes_json, sort_order, is_published, published_at, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?,?)`
    );
    const insertCourseTeacher = db.prepare(
      'INSERT INTO course_teachers (course_id, teacher_id, position) VALUES (?,?,?)'
    );
    const teacherIdBySlug = new Map(
      db.prepare('SELECT id, slug FROM teachers').all().map((r) => [r.slug, r.id])
    );
    for (const c of courses) {
      collect(c.cover);
      for (const clip of c.clips || []) collect(clip.cover);
      const info = insertCourse.run(
        c.id, c.name, c.category || '', c.cover, c.summary || '', c.intro || '', c.audience || '',
        JSON.stringify(c.facts || []), JSON.stringify(c.outline || []), JSON.stringify(c.outcomes || []),
        c.order == null ? 100 : c.order, NOW, NOW, NOW
      );
      const courseId = info.lastInsertRowid;
      out.courses++;
      // clips → 未上架视频草稿 + 关联
      (c.clips || []).forEach((clip, i) => {
        const vinfo = insertVideoDraft.run(clip.title || '课程片段', '', clip.cover, NOW, NOW);
        insertCourseVideo.run(courseId, vinfo.lastInsertRowid, i);
        out.videos++;
      });
      // teacherIds 按顺序写关联（找不到的 slug 跳过并 warn）
      (c.teacherIds || []).forEach((slug, i) => {
        const tid = teacherIdBySlug.get(slug);
        if (tid === undefined) {
          console.warn(`[seed] 课程 ${c.id} 引用的讲师不存在，已跳过：${slug}`);
          return;
        }
        insertCourseTeacher.run(courseId, tid, i);
      });
    }

    // 所有 assets/img/... 路径去重写入 media（static）
    const insertMedia = db.prepare(
      `INSERT INTO media (kind, storage, url, rel_path, original_name, mime, size_bytes)
       VALUES ('image','static',?,NULL,?,?,?)`
    );
    for (const url of [...staticImages].sort()) {
      const abs = path.join(repoRoot, url);
      let size = 0;
      try {
        size = fs.statSync(abs).size;
      } catch {
        console.warn(`[seed] 静态图片不存在，跳过 media 记录：${url}`);
        continue;
      }
      const ext = path.extname(url).toLowerCase();
      insertMedia.run(url, path.basename(url), MIME_BY_EXT[ext] || 'application/octet-stream', size);
      out.media++;
    }
  });
  run();
  console.log(`种子导入完成：讲师 ${out.teachers}、新闻 ${out.news}、视频草稿 ${out.videos}、课程 ${out.courses}、案例 ${out.cases}、素材 ${out.media}。`);
  return { skipped: false, counts: out };
}

if (require.main === module) {
  const { openDb } = require('./connection');
  const { loadConfig } = require('../config');
  const { migrate } = require('./migrate');
  const config = loadConfig();
  const db = openDb(config.dbPath);
  migrate(db);
  seed(db, { repoRoot: path.join(__dirname, '..', '..') });
  db.close();
}

module.exports = { seed, readDataFile };
