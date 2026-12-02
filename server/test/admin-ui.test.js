'use strict';
/**
 * 后台 admin.js 的 UI 回归测试（评审返工要求）。
 * 在 node:vm 中加载真实的 server/admin-ui/assets/admin.js，注入 DOM / fetch / XHR mock，
 * 驱动真实事件流（表单提交、文件选择 change、XHR load/error），不使用后端 API 测试替代。
 * 覆盖：上传 Promise 成功/进度/413/415/网络错误、课程 pairs 保存、既有记录数组字段保存、日志页渲染。
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RULES = require('../admin-ui/assets/upload-rules');
const ADMIN_SRC = fs.readFileSync(path.join(__dirname, '..', 'admin-ui', 'assets', 'admin.js'), 'utf8');

// ---------- 极简 DOM mock（只实现 admin.js 用到的 API） ----------
function parseSimple(sel) {
  const m = /^([a-zA-Z][\w-]*)?((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/.exec(sel.trim());
  if (!m) return null;
  const attrs = [];
  const attrRe = /\[([\w-]+)(?:="([^"]*)")?\]/g;
  let am;
  while ((am = attrRe.exec(m[3]))) attrs.push({ name: am[1], value: am[2] });
  return {
    tag: m[1] ? m[1].toLowerCase() : null,
    classes: (m[2].match(/\.[\w-]+/g) || []).map((c) => c.slice(1)),
    attrs
  };
}

function matchesSel(node, p) {
  if (!node.tagName) return false;
  if (p.tag && node.tagName.toLowerCase() !== p.tag) return false;
  const cls = String(node.className || '').split(/\s+/).filter(Boolean);
  for (const c of p.classes) if (!cls.includes(c)) return false;
  for (const a of p.attrs) {
    const v = node._attrs && node._attrs[a.name] !== undefined ? node._attrs[a.name] : node[a.name];
    if (a.value === undefined) {
      if (v === undefined || v === null || v === false) return false;
    } else if (String(v) !== a.value) return false;
  }
  return true;
}

class FakeNode {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = '';
    this._attrs = {};
    this._handlers = {};
    this._text = '';
    this.style = {};
  }
  get id() { return this._attrs.id || ''; }
  set id(v) { this._attrs.id = v; }
  append(...nodes) { for (const n of nodes) { n.parentNode = this; this.children.push(n); } }
  remove() {
    if (this.parentNode) {
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
    }
  }
  addEventListener(type, fn) { (this._handlers[type] = this._handlers[type] || []).push(fn); }
  dispatch(type, ev) { for (const fn of (this._handlers[type] || []).slice()) fn(ev || {}); }
  click() { this.dispatch('click', {}); }
  getAttribute(name) { const v = this._attrs[name]; return v === undefined ? null : v; }
  setAttribute(name, v) { this._attrs[name] = v; }
  get classList() {
    const self = this;
    const list = {
      add(...cs) {
        const set = new Set(String(self.className).split(/\s+/).filter(Boolean));
        cs.forEach((c) => set.add(c));
        self.className = [...set].join(' ');
      },
      remove(...cs) {
        const set = new Set(String(self.className).split(/\s+/).filter(Boolean));
        cs.forEach((c) => set.delete(c));
        self.className = [...set].join(' ');
      },
      contains(c) { return String(self.className).split(/\s+/).filter(Boolean).includes(c); },
      toggle(c, force) {
        const has = list.contains(c);
        const want = force === undefined ? !has : !!force;
        if (want) list.add(c); else list.remove(c);
        return want;
      }
    };
    return list;
  }
  get textContent() {
    if (this.children.length === 0) return this._text;
    return this.children.map((c) => c.textContent).join('');
  }
  set textContent(v) { this.children = []; this._text = String(v); }
  matches(sel) { const p = parseSimple(sel); return !!p && matchesSel(this, p); }
  closest(sel) {
    const p = parseSimple(sel);
    if (!p) return null;
    let n = this;
    while (n) { if (n.tagName && matchesSel(n, p)) return n; n = n.parentNode; }
    return null;
  }
  _descendants() {
    const out = [];
    const walk = (n) => { for (const c of n.children) { out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelectorAll(sel) {
    const segs = sel.split(/\s+/).filter(Boolean).map(parseSimple).filter(Boolean);
    if (!segs.length) return [];
    const last = segs[segs.length - 1];
    return this._descendants().filter((node) => {
      if (!matchesSel(node, last)) return false;
      let segIdx = segs.length - 2;
      let anc = node.parentNode;
      while (segIdx >= 0 && anc) {
        if (anc.tagName && matchesSel(anc, segs[segIdx])) segIdx--;
        anc = anc.parentNode;
      }
      return segIdx < 0;
    });
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

// ---------- XHR mock ----------
class MockXHR {
  constructor() {
    this.upload = new FakeNode('upload');
    this._listeners = {};
    this.headers = {};
    this.status = 0;
    this.responseText = '';
    MockXHR.instances.push(this);
  }
  open(method, url) { this.method = method; this.url = url; }
  setRequestHeader(k, v) { this.headers[k] = v; }
  send(form) { this.form = form; }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  fire(type, ev) { for (const fn of (this._listeners[type] || []).slice()) fn(ev || {}); }
  respond(status, body) { this.status = status; this.responseText = JSON.stringify(body); this.fire('load'); }
}
MockXHR.instances = [];

// ---------- harness ----------
const ADMIN_USER = { id: 1, username: 'admin', displayName: '管理员', role: 'admin' };

function makeHarness() {
  MockXHR.instances = [];
  const doc = {
    body: new FakeNode('body'),
    view: new FakeNode('main'),
    createElement: (t) => new FakeNode(t),
    querySelectorAll: () => []
  };
  doc.view.id = 'view';
  const currentUserEl = new FakeNode('span');
  const byId = {
    view: doc.view,
    'current-user': currentUserEl,
    'btn-password': new FakeNode('button'),
    'btn-logout': new FakeNode('button')
  };
  doc.getElementById = (id) => byId[id] || null;

  const calls = [];
  let router = (call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    return { status: 200, json: { data: { items: [] } } };
  };
  const fetchFn = async function (url, opts = {}) {
    const call = {
      method: (opts && opts.method) || 'GET',
      url,
      body: opts && opts.body ? JSON.parse(opts.body) : undefined,
      headers: (opts && opts.headers) || {}
    };
    calls.push(call);
    const r = router(call);
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.json };
  };

  const blocksMounts = [];
  const ctx = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: doc,
    location: { hash: '#/teachers', href: '' },
    fetch: fetchFn,
    XMLHttpRequest: MockXHR,
    FormData: class {
      constructor() { this.entries = []; }
      append(k, v, name) { this.entries.push({ k, v, name }); }
    },
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    URLSearchParams,
    confirm: () => true,
    open: () => {}
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.addEventListener = (type, fn) => { (ctx._wh = ctx._wh || {}); (ctx._wh[type] = ctx._wh[type] || []).push(fn); };
  ctx.window.BSLR_UPLOAD_RULES = RULES;
  ctx.window.BlocksEditor = {
    mounts: blocksMounts,
    mount(container, initialBlocks, opts) {
      const m = { container, initial: initialBlocks, opts, blocks: (initialBlocks || []).map((b) => ({ ...b })) };
      blocksMounts.push(m);
      return { getBlocks: () => m.blocks };
    }
  };
  vm.createContext(ctx);
  vm.runInContext(ADMIN_SRC, ctx, { filename: 'admin.js' });

  const tick = () => new Promise((r) => setImmediate(r));
  async function flush(n = 12) { for (let i = 0; i < n; i++) await tick(); }
  return {
    ctx, doc, calls, MockXHR,
    setRouter(fn) { router = fn; },
    async goTo(hash) {
      ctx.location.hash = hash;
      for (const fn of (ctx._wh && ctx._wh.hashchange) || []) fn();
      await flush();
    },
    fireWindowHashchange() {
      for (const fn of (ctx._wh && ctx._wh.hashchange) || []) fn();
    },
    flush,
    findInBody(tag) {
      const all = doc.body._descendants().filter((n) => n.tagName === String(tag).toUpperCase());
      return all[all.length - 1] || null;
    },
    submitForm() {
      const form = doc.view.querySelector('.form');
      assert.ok(form, '表单未渲染');
      form.dispatch('submit', { preventDefault() {} });
    }
  };
}

function fakeFile(name, size, type) { return { name, size, type }; }

function lastFieldErrorContaining(view, msg) {
  return view.querySelectorAll('.field-error').some((n) => String(n.textContent).includes(msg));
}

// ---------- 用例 ----------

test('admin video upload success writes fileUrl into saved record', async () => {
  const h = makeHarness();
  h.setRouter((call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    if (call.method === 'POST' && call.url === '/api/admin/videos') return { status: 201, json: { data: { id: 9 } } };
    return { status: 200, json: { data: { items: [] } } };
  });
  await h.flush(); // init: /auth/me + 首页路由
  await h.goTo('#/videos/new');

  const fileInput = h.doc.view._descendants().find((n) => n.tagName === 'INPUT' && n.type === 'file' && n.accept === 'video/mp4');
  assert.ok(fileInput, '视频文件选择控件未渲染');
  fileInput.files = [fakeFile('demo.mp4', 1024, 'video/mp4')];
  fileInput.dispatch('change');
  await h.flush(2);
  // readVideoDuration 创建的隐藏 video 元素：触发 loadedmetadata
  const metaVideo = h.findInBody('video');
  assert.ok(metaVideo, '读取时长用的 video 元素未创建');
  metaVideo.duration = 65;
  metaVideo.dispatch('loadedmetadata');
  await h.flush(2);

  const xhr = MockXHR.instances[MockXHR.instances.length - 1];
  assert.ok(xhr, '上传 XHR 未发出');
  assert.equal(xhr.method, 'POST');
  assert.equal(xhr.url, '/api/admin/media/videos');
  assert.equal(xhr.headers['X-BSLR-Admin'], '1');
  // 进度回调
  xhr.upload.dispatch('progress', { lengthComputable: true, loaded: 524288, total: 1048576 });
  await h.flush(1);
  const info = h.doc.view._descendants().find((n) => String(n.className).includes('field-hint'));
  assert.ok(info.textContent.includes('50%'), `进度未显示：${info.textContent}`);
  // 成功响应
  xhr.respond(200, { data: { url: '/uploads/2026/12/abc.mp4', kind: 'video' } });
  await h.flush(4);

  h.submitForm();
  await h.flush(6);
  const post = h.calls.find((c) => c.method === 'POST' && c.url === '/api/admin/videos');
  assert.ok(post, '保存请求未到达服务端');
  assert.equal(post.body.fileUrl, '/uploads/2026/12/abc.mp4');
  assert.equal(post.body.durationSec, 65);
});

test('admin video upload 415 rejects, shows error and finishes waiting', async () => {
  const h = makeHarness();
  await h.flush();
  await h.goTo('#/videos/new');
  const fileInput = h.doc.view._descendants().find((n) => n.tagName === 'INPUT' && n.type === 'file' && n.accept === 'video/mp4');
  fileInput.files = [fakeFile('demo.mp4', 1024, 'video/mp4')];
  fileInput.dispatch('change');
  await h.flush(2);
  const metaVideo = h.findInBody('video');
  metaVideo.dispatch('error');
  await h.flush(2);
  const xhr = MockXHR.instances[MockXHR.instances.length - 1];
  xhr.respond(415, { error: { code: 'UNSUPPORTED_MEDIA', message: '仅支持 H.264 编码的 MP4' } });
  await h.flush(4);
  assert.ok(lastFieldErrorContaining(h.doc.view, 'H.264'), '415 错误信息未展示在表单字段下');
  assert.equal(fileInput.value, '', '上传失败后 change 处理未结束（等待未解除）');
  assert.ok(!h.calls.some((c) => c.method === 'POST' && c.url === '/api/admin/videos'), '失败时不应发保存请求');
});

test('admin video upload 413 rejects, shows error and finishes waiting', async () => {
  const h = makeHarness();
  await h.flush();
  await h.goTo('#/videos/new');
  const fileInput = h.doc.view._descendants().find((n) => n.tagName === 'INPUT' && n.type === 'file' && n.accept === 'video/mp4');
  fileInput.files = [fakeFile('big.mp4', 1024, 'video/mp4')];
  fileInput.dispatch('change');
  await h.flush(2);
  h.findInBody('video').dispatch('error');
  await h.flush(2);
  const xhr = MockXHR.instances[MockXHR.instances.length - 1];
  xhr.respond(413, { error: { code: 'FILE_TOO_LARGE', message: '视频文件超过 50MB 上限（当前 63.2MB）' } });
  await h.flush(4);
  assert.ok(lastFieldErrorContaining(h.doc.view, '50MB'), '413 错误信息未展示');
  assert.equal(fileInput.value, '', '上传失败后 change 处理未结束（等待未解除）');
});

test('admin video upload network error rejects instead of hanging', async () => {
  const h = makeHarness();
  await h.flush();
  await h.goTo('#/videos/new');
  const fileInput = h.doc.view._descendants().find((n) => n.tagName === 'INPUT' && n.type === 'file' && n.accept === 'video/mp4');
  fileInput.files = [fakeFile('demo.mp4', 1024, 'video/mp4')];
  fileInput.dispatch('change');
  await h.flush(2);
  h.findInBody('video').dispatch('error');
  await h.flush(2);
  const xhr = MockXHR.instances[MockXHR.instances.length - 1];
  xhr.fire('error'); // 网络层错误（无 HTTP 状态）
  await h.flush(4);
  assert.ok(lastFieldErrorContaining(h.doc.view, '网络错误'), '网络错误未展示');
  assert.equal(fileInput.value, '', '网络错误后 change 处理未结束（等待未解除）');
});

test('admin image upload success sets record field', async () => {
  const h = makeHarness();
  h.setRouter((call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    if (call.method === 'POST' && call.url === '/api/admin/teachers') return { status: 201, json: { data: { id: 1 } } };
    return { status: 200, json: { data: { items: [] } } };
  });
  await h.flush();
  await h.goTo('#/teachers/new');
  const fileInput = h.doc.view._descendants().find((n) => n.tagName === 'INPUT' && n.type === 'file' && String(n.accept).includes('image/'));
  assert.ok(fileInput, '图片上传控件未渲染');
  fileInput.files = [fakeFile('photo.jpg', 1024, 'image/jpeg')];
  fileInput.dispatch('change');
  await h.flush(2);
  const xhr = MockXHR.instances[MockXHR.instances.length - 1];
  assert.equal(xhr.url, '/api/admin/media/images');
  xhr.respond(200, { data: { url: '/uploads/2026/12/photo.jpg', kind: 'image' } });
  await h.flush(4);
  h.submitForm();
  await h.flush(6);
  const post = h.calls.find((c) => c.method === 'POST' && c.url === '/api/admin/teachers');
  assert.ok(post, '保存请求未到达服务端');
  assert.equal(post.body.photoUrl, '/uploads/2026/12/photo.jpg');
});

test('admin course form saves pairs fields (new record)', async () => {
  const h = makeHarness();
  h.setRouter((call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    if (call.method === 'POST' && call.url === '/api/admin/courses') return { status: 201, json: { data: { id: 5 } } };
    return { status: 200, json: { data: { items: [] } } };
  });
  await h.flush();
  await h.goTo('#/courses/new');

  // 填写文本字段
  const texts = h.doc.view.querySelectorAll('input[type=text]');
  texts[0].value = 'new-course'; texts[0].dispatch('input');
  texts[1].value = '测试课程'; texts[1].dispatch('input');

  // 填写第一个 pairs 字段（facts）
  const pairA = h.doc.view.querySelector('.pair-a');
  const pairB = h.doc.view.querySelector('.pair-b');
  pairA.value = '课时'; pairA.dispatch('input');
  pairB.value = '54'; pairB.dispatch('input');

  h.submitForm();
  await h.flush(6);
  const post = h.calls.find((c) => c.method === 'POST' && c.url === '/api/admin/courses');
  assert.ok(post, '课程保存请求未到达服务端（保存前抛了异常）');
  assert.deepEqual(post.body.facts, [['课时', '54']]);
  assert.deepEqual(post.body.outcomes, []);
});

test('admin course edit keeps untouched pairs and link ids', async () => {
  const h = makeHarness();
  const course = {
    id: 1, slug: 'c1', name: '既有课程', coverUrl: 'assets/img/courses/c1.jpg',
    facts: [['课时', '54']], outcomes: [['标题', '说明']], outline: ['第一课'],
    teacherIds: [2, 1], videoIds: [3], sortOrder: 20
  };
  h.setRouter((call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    if (call.method === 'GET' && call.url === '/api/admin/courses/1') return { status: 200, json: { data: course } };
    if (call.method === 'PUT' && call.url === '/api/admin/courses/1') return { status: 200, json: { data: course } };
    return { status: 200, json: { data: { items: [] } } };
  });
  await h.flush();
  await h.goTo('#/courses/1');

  // 只改课程名，不触碰 pairs / lines / multiselect
  const texts = h.doc.view.querySelectorAll('input[type=text]');
  const nameInput = texts.find((n) => n.value === '既有课程');
  nameInput.value = '既有课程（改名）'; nameInput.dispatch('input');

  h.submitForm();
  await h.flush(6);
  const put = h.calls.find((c) => c.method === 'PUT' && c.url === '/api/admin/courses/1');
  assert.ok(put, '课程更新请求未到达服务端');
  assert.deepEqual(put.body.facts, [['课时', '54']]);
  assert.deepEqual(put.body.outcomes, [['标题', '说明']]);
  assert.deepEqual(put.body.outline, ['第一课']);
  assert.deepEqual(put.body.teacherIds, [2, 1]);
  assert.deepEqual(put.body.videoIds, [3]);
});

test('admin edit existing record keeps untouched array fields', async () => {
  const h = makeHarness();
  const teacher = {
    id: 1, slug: 't1', name: '讲师一', role: '头衔', tagline: '一句话',
    highlights: ['亮点一', '亮点二'], bio: ['第一段', '第二段'], experience: ['经历一'],
    photoUrl: 'assets/img/team/t1.jpg', isFeatured: false, sortOrder: 10
  };
  h.setRouter((call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    if (call.method === 'GET' && call.url === '/api/admin/teachers/1') return { status: 200, json: { data: teacher } };
    if (call.method === 'PUT' && call.url === '/api/admin/teachers/1') return { status: 200, json: { data: teacher } };
    return { status: 200, json: { data: { items: [] } } };
  });
  await h.flush();
  await h.goTo('#/teachers/1');

  // 只改姓名，不触碰 highlights / bio / experience（保持数组原样）
  const nameInput = h.doc.view.querySelectorAll('input[type=text]').find((n) => n.value === '讲师一');
  assert.ok(nameInput, '既有讲师姓名输入框未初始化');
  nameInput.value = '讲师一（改名）'; nameInput.dispatch('input');

  h.submitForm();
  await h.flush(6);
  const put = h.calls.find((c) => c.method === 'PUT' && c.url === '/api/admin/teachers/1');
  assert.ok(put, '更新请求未到达服务端（数组字段未编辑时保存抛了异常）');
  assert.deepEqual(put.body.highlights, ['亮点一', '亮点二']);
  assert.deepEqual(put.body.bio, ['第一段', '第二段']);
  assert.deepEqual(put.body.experience, ['经历一']);
});

test('admin logs page renders entries without error', async () => {
  const h = makeHarness();
  h.setRouter((call) => {
    if (call.url === '/api/admin/auth/me') return { status: 200, json: { user: ADMIN_USER } };
    if (call.url.startsWith('/api/admin/audit-logs')) {
      return {
        status: 200,
        json: {
          data: {
            items: [
              { createdAt: '2026-12-02T01:02:03Z', username: 'admin', action: 'login', entity: 'auth', entityId: null, detail: {} },
              { createdAt: '2026-12-02T01:03:03Z', username: 'admin', action: 'create', entity: 'teachers', entityId: 1, detail: { title: '讲师一' }, ip: '127.0.0.1' }
            ]
          }
        }
      };
    }
    return { status: 200, json: { data: { items: [] } } };
  });
  await h.flush();
  await h.goTo('#/logs'); // 旧实现在此抛 append(...).firstChild TypeError
  const h1 = h.doc.view.querySelector('h1');
  assert.equal(h1 && h1.textContent, '操作日志');
  const rows = h.doc.view.querySelectorAll('tr');
  assert.ok(rows.length >= 3, '日志表格行未渲染');
  assert.ok(h.doc.view.textContent.includes('login'));
  assert.ok(h.doc.view.textContent.includes('create'));
});
