'use strict';
const { ValidationError } = require('./errors');

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATIC_IMG_RE = /^assets\/img\/[a-z0-9/_.-]+\.(jpg|jpeg|png|webp)$/;
const UPLOAD_RE = /^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|mp4)$/;
const NUL_RE = /\u0000/;

function isPlainString(v) {
  return typeof v === 'string' && !NUL_RE.test(v);
}

/** 字符串：trim、长度区间；返回 {ok,value} 或 {ok:false,msg} */
function str(min, max) {
  return {
    type: 'str',
    validate(v) {
      if (v === undefined || v === null) v = '';
      if (typeof v !== 'string' || NUL_RE.test(v)) return { ok: false, msg: '必须是字符串' };
      const t = v.trim();
      if (t.length < min || t.length > max) return { ok: false, msg: `长度需在 ${min}–${max} 之间` };
      return { ok: true, value: t };
    }
  };
}

function slug() {
  const base = str(1, 80);
  return {
    type: 'slug',
    validate(v) {
      const r = base.validate(v);
      if (!r.ok) return { ok: false, msg: 'slug 不能为空' };
      if (!SLUG_RE.test(r.value)) return { ok: false, msg: '只能用小写字母、数字、短横线' };
      return r;
    }
  };
}

/** YYYY-MM-DD */
function date() {
  return {
    type: 'date',
    validate(v) {
      if (typeof v !== 'string' || !DATE_RE.test(v)) return { ok: false, msg: '必须是 YYYY-MM-DD 格式' };
      const d = new Date(v + 'T00:00:00Z');
      if (Number.isNaN(d.getTime())) return { ok: false, msg: '不是有效的日期' };
      if (d.toISOString().slice(0, 10) !== v) return { ok: false, msg: '不是有效的日期' };
      return { ok: true, value: v };
    }
  };
}

function int(min, max) {
  return {
    type: 'int',
    validate(v) {
      const n = typeof v === 'number' ? v : (v !== undefined && v !== null && v !== '' && !NUL_RE.test(String(v)) ? Number(v) : NaN);
      if (!Number.isInteger(n)) return { ok: false, msg: '必须是整数' };
      if (n < min || n > max) return { ok: false, msg: `范围 ${min}–${max}` };
      return { ok: true, value: n };
    }
  };
}

function bool() {
  return {
    type: 'bool',
    validate(v) {
      if (v === true || v === 1 || v === '1') return { ok: true, value: 1 };
      if (v === false || v === 0 || v === '0' || v === undefined || v === null || v === '') return { ok: true, value: 0 };
      return { ok: false, msg: '必须是布尔值' };
    }
  };
}

/** 字符串数组，默认 ''（可空）→ [] */
function strList(maxItems, maxLen) {
  return {
    type: 'strList',
    validate(v) {
      if (v === undefined || v === null || v === '') return { ok: true, value: [] };
      if (!Array.isArray(v)) return { ok: false, msg: '必须是数组' };
      if (v.length > maxItems) return { ok: false, msg: `最多 ${maxItems} 项` };
      const out = [];
      for (const item of v) {
        if (!isPlainString(item)) return { ok: false, msg: '数组项必须是字符串' };
        const t = item.trim();
        if (t.length < 1 || t.length > maxLen) return { ok: false, msg: `每项长度 1–${maxLen}` };
        out.push(t);
      }
      return { ok: true, value: out };
    }
  };
}

/** 二元组数组 [[a,b]] */
function pairList(maxItems, maxLen) {
  return {
    type: 'pairList',
    validate(v) {
      if (v === undefined || v === null || v === '') return { ok: true, value: [] };
      if (!Array.isArray(v)) return { ok: false, msg: '必须是数组' };
      if (v.length > maxItems) return { ok: false, msg: `最多 ${maxItems} 项` };
      const out = [];
      for (const pair of v) {
        if (!Array.isArray(pair) || pair.length !== 2 || !isPlainString(pair[0]) || !isPlainString(pair[1])) {
          return { ok: false, msg: '每项必须是 [名称, 内容] 二元组' };
        }
        const a = pair[0].trim();
        const b = pair[1].trim();
        if (a.length < 1 || a.length > maxLen || b.length < 1 || b.length > maxLen) {
          return { ok: false, msg: `每列长度 1–${maxLen}` };
        }
        out.push([a, b]);
      }
      return { ok: true, value: out };
    }
  };
}

/** 素材 URL：仓库内置图或上传件（不含 ..） */
function mediaUrl(kind) {
  return {
    type: 'mediaUrl',
    validate(v) {
      if (typeof v !== 'string' || v.includes('..') || NUL_RE.test(v)) {
        return { ok: false, msg: '不合法的素材地址' };
      }
      const isStatic = STATIC_IMG_RE.test(v);
      const m = v.match(UPLOAD_RE);
      const isUpload = !!m;
      if (!isStatic && !isUpload) return { ok: false, msg: '只能使用仓库内置图片或已上传素材' };
      if (kind) {
        const ext = isStatic ? v.split('.').pop() : m[1];
        const isVideoExt = ext === 'mp4';
        if (kind === 'image' && isVideoExt) return { ok: false, msg: '必须是图片地址' };
        if (kind === 'video' && !isVideoExt) return { ok: false, msg: '必须是视频地址' };
      }
      return { ok: true, value: v };
    }
  };
}

/** 数字 id 数组 */
function idList() {
  return {
    type: 'idList',
    validate(v) {
      if (v === undefined || v === null || v === '') return { ok: true, value: [] };
      if (!Array.isArray(v)) return { ok: false, msg: '必须是数组' };
      if (v.length > 100) return { ok: false, msg: '最多 100 项' };
      const out = [];
      for (const item of v) {
        const n = typeof item === 'number' ? item : (typeof item === 'string' && /^\d+$/.test(item) ? Number(item) : NaN);
        if (!Number.isInteger(n) || n < 1) return { ok: false, msg: '必须是正整数 id' };
        if (out.includes(n)) return { ok: false, msg: '不能有重复 id' };
        out.push(n);
      }
      return { ok: true, value: out };
    }
  };
}

/**
 * 按 fieldDefs 校验请求体：只取声明字段，多余忽略。
 * fieldDefs: { camelName: {validator, required?} } → 返回 { value: {camelName: value} }，失败抛 ValidationError。
 */
function validateBody(fieldDefs, body) {
  const value = {};
  const fields = {};
  let hasError = false;
  for (const [name, def] of Object.entries(fieldDefs)) {
    const input = body ? body[name] : undefined;
    if ((input === undefined || input === null || input === '') && !def.required) {
      value[name] = def.default !== undefined ? def.default : null;
      continue;
    }
    const r = def.validator.validate(input);
    if (!r.ok) {
      fields[name] = r.msg;
      hasError = true;
    } else {
      value[name] = r.value;
    }
  }
  if (hasError) throw new ValidationError(fields);
  return { value };
}

module.exports = {
  str, slug, date, int, bool, strList, pairList, mediaUrl, idList, validateBody,
  SLUG_RE, STATIC_IMG_RE, UPLOAD_RE
};
