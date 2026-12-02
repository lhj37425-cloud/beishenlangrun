'use strict';
const v = require('../lib/validate');

/**
 * 模块定义（design.md 5.4/5.5）。
 * fields: { camelName: { col, validator, json?, required?, default?, mediaKind?, special? } }
 *  - json: 列存 JSON 字符串，API 返回解析后的数组
 *  - mediaKind: 该 url 字段必须在 media 表中存在且未删除
 *  - special: 'body'（normalizeBlocks）| 'gallery'（图片 url 数组）| 'teacherIds' | 'videoIds'（关联表）
 */
const MODULES = {
  teachers: {
    table: 'teachers',
    hasSlug: true,
    titleCol: 'name',
    defaultSort: 'sortOrder',
    fields: {
      slug: { col: 'slug', validator: v.slug(), required: true },
      name: { col: 'name', validator: v.str(1, 50), required: true },
      role: { col: 'role', validator: v.str(0, 100), default: '' },
      tagline: { col: 'tagline', validator: v.str(0, 200), default: '' },
      highlights: { col: 'highlights_json', validator: v.strList(10, 100), json: true, default: [] },
      bio: { col: 'bio_json', validator: v.strList(20, 2000), json: true, default: [] },
      experience: { col: 'experience_json', validator: v.strList(20, 200), json: true, default: [] },
      photoUrl: { col: 'photo_url', validator: v.mediaUrl('image'), required: true, mediaKind: 'image' },
      isFeatured: { col: 'is_featured', validator: v.bool(), default: 0 },
      sortOrder: { col: 'sort_order', validator: v.int(0, 999999), default: 100 }
    }
  },
  news: {
    table: 'news',
    hasSlug: true,
    titleCol: 'title',
    defaultSort: 'publishDate',
    fields: {
      slug: { col: 'slug', validator: v.slug(), required: true },
      title: { col: 'title', validator: v.str(1, 120), required: true },
      category: { col: 'category', validator: v.str(0, 30), default: '' },
      coverUrl: { col: 'cover_url', validator: v.mediaUrl('image'), required: true, mediaKind: 'image' },
      summary: { col: 'summary', validator: v.str(0, 300), default: '' },
      body: { col: 'body_json', special: 'body', required: true },
      gallery: { col: 'gallery_json', special: 'gallery', json: true, default: [] },
      publishDate: { col: 'publish_date', validator: v.date(), required: true },
      isPinned: { col: 'is_pinned', validator: v.bool(), default: 0 }
    }
  },
  videos: {
    table: 'videos',
    hasSlug: false,
    titleCol: 'title',
    defaultSort: 'sortOrder',
    fields: {
      title: { col: 'title', validator: v.str(1, 100), required: true },
      intro: { col: 'intro', validator: v.str(0, 500), default: '' },
      coverUrl: { col: 'cover_url', validator: v.mediaUrl('image'), required: true, mediaKind: 'image' },
      fileUrl: { col: 'file_url', validator: v.mediaUrl('video'), mediaKind: 'video' },
      durationSec: { col: 'duration_sec', validator: v.int(0, 3600) },
      sortOrder: { col: 'sort_order', validator: v.int(0, 999999), default: 100 }
    }
  },
  courses: {
    table: 'courses',
    hasSlug: true,
    titleCol: 'name',
    defaultSort: 'sortOrder',
    fields: {
      slug: { col: 'slug', validator: v.slug(), required: true },
      name: { col: 'name', validator: v.str(1, 100), required: true },
      category: { col: 'category', validator: v.str(0, 30), default: '' },
      coverUrl: { col: 'cover_url', validator: v.mediaUrl('image'), required: true, mediaKind: 'image' },
      summary: { col: 'summary', validator: v.str(0, 200), default: '' },
      intro: { col: 'intro', validator: v.str(0, 3000), default: '' },
      audience: { col: 'audience', validator: v.str(0, 200), default: '' },
      facts: { col: 'facts_json', validator: v.pairList(12, 100), json: true, default: [] },
      outline: { col: 'outline_json', validator: v.strList(30, 200), json: true, default: [] },
      outcomes: { col: 'outcomes_json', validator: v.pairList(12, 100), json: true, default: [] },
      teacherIds: { special: 'teacherIds', validator: v.idList(), default: [] },
      videoIds: { special: 'videoIds', validator: v.idList(), default: [] },
      sortOrder: { col: 'sort_order', validator: v.int(0, 999999), default: 100 }
    }
  },
  cases: {
    table: 'cases',
    hasSlug: true,
    titleCol: 'title',
    defaultSort: 'sortOrder',
    fields: {
      slug: { col: 'slug', validator: v.slug(), required: true },
      caseNo: { col: 'case_no', validator: v.str(0, 10), default: '' },
      industry: { col: 'industry', validator: v.str(0, 50), default: '' },
      title: { col: 'title', validator: v.str(1, 100), required: true },
      summary: { col: 'summary', validator: v.str(0, 1000), default: '' },
      problem: { col: 'problem', validator: v.str(0, 1000), default: '' },
      people: { col: 'people', validator: v.str(0, 1000), default: '' },
      highlight: { col: 'highlight', validator: v.str(0, 1000), default: '' },
      evaluation: { col: 'evaluation', validator: v.str(0, 1000), default: '' },
      imageUrl: { col: 'image_url', validator: v.mediaUrl('image'), required: true, mediaKind: 'image' },
      steps: { col: 'steps_json', validator: v.strList(20, 300), json: true, default: [] },
      deliverables: { col: 'deliverables_json', validator: v.strList(20, 300), json: true, default: [] },
      isFeatured: { col: 'is_featured', validator: v.bool(), default: 0 },
      sortOrder: { col: 'sort_order', validator: v.int(0, 999999), default: 100 }
    }
  }
};

/** 列表排序白名单。 */
const SORT_WHITELIST = {
  sortOrder: 'sort_order',
  updatedAt: 'updated_at',
  publishDate: 'publish_date'
};

module.exports = { MODULES, SORT_WHITELIST };
