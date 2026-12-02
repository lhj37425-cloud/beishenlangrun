'use strict';
/* 北深朗润管理后台（原生 JS 单页，design.md 8.2）。禁止 innerHTML 拼接数据。 */
(function () {
  const view = document.getElementById('view');
  const RULES = window.BSLR_UPLOAD_RULES;

  // ---------- 工具 ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  async function api(method, url, body) {
    const opts = { method, headers: { 'X-BSLR-Admin': '1' }, credentials: 'same-origin' };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    if (res.status === 401) {
      window.location.href = '/admin/login.html';
      throw new Error('请先登录');
    }
    let data = null;
    if (res.status !== 204) data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = (data && data.error) || { message: `请求失败（${res.status}）` };
      const e = new Error(err.message);
      e.fields = err.fields || {};
      e.usages = err.usages;
      throw e;
    }
    return data && Object.prototype.hasOwnProperty.call(data, 'data') ? data.data : data;
  }

  function fmtDate(s) {
    if (!s) return '–';
    return String(s).replace('T', ' ').replace(/\.\d+Z$/, '').replace(/Z$/, '');
  }

  function toast(msg) {
    const t = el('div', 'field-hint', msg);
    t.style.cssText = 'position:fixed;top:60px;right:20px;background:#1f2933;color:#fff;padding:10px 16px;border-radius:6px;z-index:99;';
    document.body.append(t);
    setTimeout(() => t.remove(), 2600);
  }

  function modal(title, contentEl) {
    const mask = el('div', 'modal-mask');
    const box = el('div', 'modal');
    const head = el('div', 'modal-head');
    head.append(el('h3', null, title));
    const close = el('button', 'btn btn--small', '关闭');
    close.type = 'button';
    close.addEventListener('click', () => mask.remove());
    head.append(close);
    const body = el('div', 'modal-body');
    body.append(contentEl);
    box.append(head, body);
    mask.append(box);
    mask.addEventListener('click', (e) => { if (e.target === mask) mask.remove(); });
    document.body.append(mask);
    return mask;
  }

  // ---------- 上传（XHR 显示进度；服务端校验独立完整） ----------
  /** 标准 Promise：resolve(media 记录)；413/415/网络错误/取消/超时均 reject。 */
  function uploadFile(file, kind, onProgress) {
    return new Promise((resolve, reject) => {
      const clientError = RULES.checkClientFile(file, kind);
      if (clientError) { reject(new Error(clientError)); return; }
      const form = new FormData();
      form.append('file', file, file.name);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/admin/media/${kind === 'video' ? 'videos' : 'images'}`);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-BSLR-Admin', '1');
      let settled = false;
      const fail = (err) => { if (!settled) { settled = true; reject(err); } };
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable && typeof onProgress === 'function') {
          onProgress(`上传中 ${Math.round((e.loaded / e.total) * 100)}%`);
        }
      });
      xhr.addEventListener('load', () => {
        let body = null;
        try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) {
          if (!settled) { settled = true; resolve(body.data); }
        } else {
          fail(new Error((body && body.error && body.error.message) || `上传失败（${xhr.status}）`));
        }
      });
      xhr.addEventListener('error', () => fail(new Error('网络错误，上传失败')));
      xhr.addEventListener('abort', () => fail(new Error('上传已取消')));
      xhr.addEventListener('timeout', () => fail(new Error('上传超时')));
      xhr.send(form);
    });
  }

  /** 读视频时长（loadedmetadata）。 */
  function readVideoDuration(file) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.style.display = 'none';
      v.src = URL.createObjectURL(file);
      v.addEventListener('loadedmetadata', () => {
        URL.revokeObjectURL(v.src);
        resolve(Math.round(v.duration) || null);
      });
      v.addEventListener('error', () => resolve(null));
      document.body.append(v);
      setTimeout(() => v.remove(), 5000);
    });
  }

  // ---------- 图库选择弹窗 ----------
  async function pickImage() {
    return new Promise((resolve) => {
      const wrap = el('div');
      const grid = el('div', 'media-grid');
      const top = el('div', 'toolbar');
      const search = el('input');
      search.type = 'text';
      search.placeholder = '搜索文件名 / 说明';
      const upBtn = el('button', 'btn btn--primary', '上传新图片');
      upBtn.type = 'button';
      top.append(search, upBtn);
      const pager = el('div', 'pager');
      let page = 1;
      let selected = null;

      const load = async () => {
        grid.textContent = '';
        const q = encodeURIComponent(search.value.trim());
        const data = await api('GET', `/api/admin/media?kind=image&page=${page}&pageSize=30${q ? `&q=${q}` : ''}`);
        for (const item of data.items) {
          const card = el('div', 'media-card');
          const img = el('img');
          img.src = item.url;
          img.alt = item.alt || item.originalName;
          card.append(img, el('div', 'meta', item.alt || item.originalName || item.url));
          card.addEventListener('click', () => {
            selected = item.url;
            grid.querySelectorAll('.selected').forEach((n) => n.classList.remove('selected'));
            card.classList.add('selected');
          });
          grid.append(card);
        }
        pager.textContent = '';
        const prev = el('button', 'btn btn--small', '上一页');
        prev.type = 'button';
        prev.disabled = page <= 1;
        prev.addEventListener('click', () => { page--; load(); });
        const next = el('button', 'btn btn--small', '下一页');
        next.type = 'button';
        next.disabled = page * 30 >= data.total;
        next.addEventListener('click', () => { page++; load(); });
        pager.append(prev, el('span', null, `共 ${data.total} 张`), next);
      };

      const fileInput = el('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/jpeg,image/png,image/webp';
      fileInput.style.display = 'none';
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        if (!file) return;
        try {
          const media = await uploadFile(file, 'image');
          mask.remove();
          resolve({ url: media.url });
        } catch (e) {
          toast(e.message);
        }
      });
      upBtn.addEventListener('click', () => fileInput.click());
      search.addEventListener('change', () => { page = 1; load(); });

      const actions = el('div', 'form-actions');
      const ok = el('button', 'btn btn--primary', '选择');
      ok.type = 'button';
      ok.addEventListener('click', () => {
        mask.remove();
        resolve(selected ? { url: selected } : null);
      });
      actions.append(ok);
      wrap.append(top, grid, pager, actions, fileInput);
      const mask = modal('选择图片', wrap);
      load();
    });
  }

  // ---------- 模块与表单定义（5.5 一一对应） ----------
  const MODULES = {
    teachers: { name: '讲师团队', titleField: 'name' },
    news: { name: '新闻', titleField: 'title' },
    videos: { name: '视频', titleField: 'title' },
    courses: { name: 'AI 课程', titleField: 'name' },
    cases: { name: '应用案例', titleField: 'title' }
  };

  const MODULE_FORMS = {
    teachers: [
      { key: 'slug', label: 'slug（URL 标识）', type: 'text', required: true, hint: '小写字母、数字、短横线' },
      { key: 'name', label: '姓名', type: 'text', required: true },
      { key: 'role', label: '头衔', type: 'text' },
      { key: 'tagline', label: '一句话介绍', type: 'textarea' },
      { key: 'highlights', label: '亮点', type: 'lines', hint: '一行一项' },
      { key: 'bio', label: '个人简介', type: 'paragraphs', hint: '空行分段' },
      { key: 'experience', label: '主要经历', type: 'lines', hint: '一行一项' },
      { key: 'photoUrl', label: '头像', type: 'image', required: true },
      { key: 'isFeatured', label: '首页推荐标记', type: 'checkbox' },
      { key: 'sortOrder', label: '排序（小的在前）', type: 'number', default: 100 }
    ],
    news: [
      { key: 'slug', label: 'slug（URL 标识）', type: 'text', required: true, hint: '小写字母、数字、短横线' },
      { key: 'title', label: '标题', type: 'text', required: true },
      { key: 'category', label: '分类', type: 'text' },
      { key: 'coverUrl', label: '封面', type: 'image', required: true },
      { key: 'summary', label: '摘要', type: 'textarea' },
      { key: 'publishDate', label: '发布日期', type: 'date', required: true },
      { key: 'isPinned', label: '置顶', type: 'checkbox' },
      { key: 'body', label: '正文（图文穿插）', type: 'blocks', required: true },
      { key: 'gallery', label: '现场照片', type: 'images' }
    ],
    videos: [
      { key: 'title', label: '标题', type: 'text', required: true },
      { key: 'intro', label: '简介', type: 'textarea' },
      { key: 'coverUrl', label: '封面（必填）', type: 'image', required: true },
      { key: 'fileUrl', label: '视频文件（≤50MB，H.264 MP4）', type: 'video' },
      { key: 'durationSec', label: '时长（秒）', type: 'number' },
      { key: 'sortOrder', label: '排序（小的在前）', type: 'number', default: 100 }
    ],
    courses: [
      { key: 'slug', label: 'slug（URL 标识）', type: 'text', required: true, hint: '小写字母、数字、短横线' },
      { key: 'name', label: '课程名称', type: 'text', required: true },
      { key: 'category', label: '分类', type: 'text' },
      { key: 'coverUrl', label: '封面', type: 'image', required: true },
      { key: 'summary', label: '一句话目标', type: 'text' },
      { key: 'intro', label: '课程介绍', type: 'textarea', tall: true },
      { key: 'audience', label: '适合人群', type: 'text' },
      { key: 'facts', label: '课程信息', type: 'pairs', hint: '每行 [名称, 内容]' },
      { key: 'outline', label: '课程大纲', type: 'lines', hint: '一行一项' },
      { key: 'outcomes', label: '学习成果', type: 'pairs', hint: '每行 [标题, 说明]' },
      { key: 'teacherIds', label: '关联讲师（可上下调序）', type: 'multiselect', source: 'teachers', labelKey: 'name' },
      { key: 'videoIds', label: '关联视频（可上下调序）', type: 'multiselect', source: 'videos', labelKey: 'title' },
      { key: 'sortOrder', label: '排序（小的在前）', type: 'number', default: 100 }
    ],
    cases: [
      { key: 'slug', label: 'slug（URL 标识）', type: 'text', required: true, hint: '小写字母、数字、短横线' },
      { key: 'caseNo', label: '编号', type: 'text' },
      { key: 'industry', label: '行业', type: 'text' },
      { key: 'title', label: '标题', type: 'text', required: true },
      { key: 'summary', label: '案例概览', type: 'textarea' },
      { key: 'imageUrl', label: '配图', type: 'image', required: true },
      { key: 'problem', label: '业务问题', type: 'textarea' },
      { key: 'steps', label: '应用方式', type: 'lines', hint: '一行一项' },
      { key: 'people', label: '人员分工', type: 'textarea' },
      { key: 'deliverables', label: '交付成果', type: 'lines', hint: '一行一项' },
      { key: 'highlight', label: '亮点', type: 'textarea' },
      { key: 'evaluation', label: '评估重点', type: 'textarea' },
      { key: 'isFeatured', label: '首页优先展示', type: 'checkbox' },
      { key: 'sortOrder', label: '排序（小的在前）', type: 'number', default: 100 }
    ]
  };

  // ---------- 列表页 ----------
  const state = { filters: {} };

  async function renderList(moduleKey) {
    const mod = MODULES[moduleKey];
    const f = state.filters[moduleKey] || (state.filters[moduleKey] = { q: '', status: 'all', page: 1 });
    view.textContent = '';
    const title = el('div', 'page-title');
    title.append(el('h1', null, `${mod.name}管理`));
    const createBtn = el('button', 'btn btn--primary', '＋ 新增');
    createBtn.type = 'button';
    createBtn.addEventListener('click', () => { location.hash = `#/${moduleKey}/new`; });
    title.append(createBtn);

    const toolbar = el('div', 'toolbar');
    const q = el('input');
    q.type = 'text';
    q.placeholder = '搜索标题';
    q.value = f.q;
    const status = el('select');
    for (const [v, label] of [['all', '全部'], ['published', '已上架'], ['offline', '已下架']]) {
      const opt = el('option', null, label);
      opt.value = v;
      status.append(opt);
    }
    status.value = f.status;
    const searchBtn = el('button', 'btn', '搜索');
    searchBtn.type = 'button';
    searchBtn.addEventListener('click', () => { f.q = q.value.trim(); f.page = 1; renderList(moduleKey); });
    toolbar.append(q, status, searchBtn);
    status.addEventListener('change', () => { f.status = status.value; f.page = 1; renderList(moduleKey); });

    const isNews = moduleKey === 'news';
    const sortParam = isNews ? 'publishDate' : 'sortOrder';
    const params = new URLSearchParams({
      q: f.q, status: f.status, page: String(f.page), pageSize: '20',
      sort: sortParam, order: isNews ? 'desc' : 'asc'
    });
    const data = await api('GET', `/api/admin/${moduleKey}?${params}`);

    const table = el('table', 'list');
    const thead = el('thead');
    const trh = el('tr');
    if (!isNews) trh.append(el('th', null, '排序'));
    if (moduleKey !== 'news' && moduleKey !== 'cases') trh.append(el('th', null, '封面'));
    trh.append(el('th', null, '标题'));
    if (isNews) {
      trh.append(el('th', null, '发布日期'), el('th', null, '置顶'), el('th', null, '分类'));
    }
    trh.append(el('th', null, '状态'), el('th', null, '更新时间'), el('th', null, '操作'));
    thead.append(trh);
    const tbody = el('tbody');
    for (const item of data.items) {
      const tr = el('tr');
      if (!isNews) {
        const tdOrder = el('td');
        const ops = el('div', 'row-actions');
        const up = el('button', 'btn btn--small', '↑');
        up.type = 'button';
        up.disabled = data.items.indexOf(item) === 0;
        const down = el('button', 'btn btn--small', '↓');
        down.type = 'button';
        down.disabled = data.items.indexOf(item) === data.items.length - 1;
        up.addEventListener('click', () => moveItem(moduleKey, data.items, item, -1));
        down.addEventListener('click', () => moveItem(moduleKey, data.items, item, 1));
        ops.append(up, down);
        tdOrder.append(ops);
        tr.append(tdOrder);
      }
      const coverUrl = item.coverUrl || item.photoUrl || item.imageUrl;
      if (moduleKey !== 'news' && moduleKey !== 'cases') {
        const tdImg = el('td');
        const img = el('img', 'thumb');
        img.src = coverUrl || '';
        img.alt = '';
        tdImg.append(img);
        tr.append(tdImg);
      }
      tr.append(el('td', null, item[mod.titleField] || `#${item.id}`));
      if (isNews) {
        tr.append(el('td', null, item.publishDate || '–'), el('td', null, item.isPinned ? '置顶' : ''), el('td', null, item.category || ''));
      }
      const tdStatus = el('td');
      tdStatus.append(el('span', item.isPublished ? 'badge badge--on' : 'badge badge--off', item.isPublished ? '已上架' : '已下架'));
      tr.append(tdStatus, el('td', null, fmtDate(item.updatedAt)));
      const tdOps = el('td');
      const ops = el('div', 'row-actions');
      const edit = el('button', 'btn btn--small', '编辑');
      edit.type = 'button';
      edit.addEventListener('click', () => { location.hash = `#/${moduleKey}/${item.id}`; });
      const pub = el('button', 'btn btn--small', item.isPublished ? '下架' : '上架');
      pub.type = 'button';
      pub.addEventListener('click', async () => {
        try {
          await api('POST', `/api/admin/${moduleKey}/${item.id}/${item.isPublished ? 'unpublish' : 'publish'}`);
          renderList(moduleKey);
        } catch (e) { toast(e.message); }
      });
      const del = el('button', 'btn btn--small btn--danger', '删除');
      del.type = 'button';
      del.addEventListener('click', async () => {
        if (!window.confirm(`确定删除「${item[mod.titleField]}」？删除后不再显示，数据保留。`)) return;
        try {
          await api('DELETE', `/api/admin/${moduleKey}/${item.id}`);
          renderList(moduleKey);
        } catch (e) { toast(e.message); }
      });
      ops.append(edit, pub, del);
      tdOps.append(ops);
      tr.append(tdOps);
      tbody.append(tr);
    }
    if (data.items.length === 0) {
      const tr = el('tr');
      tr.append(el('td', null, '暂无数据'));
      tbody.append(tr);
    }
    table.append(thead, tbody);

    const pager = el('div', 'pager');
    const prev = el('button', 'btn btn--small', '上一页');
    prev.type = 'button';
    prev.disabled = f.page <= 1;
    prev.addEventListener('click', () => { f.page--; renderList(moduleKey); });
    const next = el('button', 'btn btn--small', '下一页');
    next.type = 'button';
    next.disabled = f.page * 20 >= data.total;
    next.addEventListener('click', () => { f.page++; renderList(moduleKey); });
    pager.append(prev, el('span', null, `第 ${f.page} 页 · 共 ${data.total} 条`), next);

    view.append(title, toolbar, table, pager);
  }

  async function moveItem(moduleKey, items, item, dir) {
    const ids = items.map((i) => i.id);
    const i = ids.indexOf(item.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    try {
      await api('POST', `/api/admin/${moduleKey}/reorder`, { ids });
      renderList(moduleKey);
    } catch (e) { toast(e.message); }
  }

  // ---------- 表单页 ----------
  const formState = {};

  async function renderForm(moduleKey, id) {
    const mod = MODULES[moduleKey];
    const defs = MODULE_FORMS[moduleKey];
    view.textContent = '';
    const title = el('div', 'page-title');
    title.append(el('h1', null, id ? `编辑${mod.name}` : `新增${mod.name}`));
    const back = el('button', 'btn', '返回列表');
    back.type = 'button';
    back.addEventListener('click', () => { location.hash = `#/${moduleKey}`; });
    title.append(back);
    view.append(title);

    let record = {};
    let original = null;
    if (id) {
      original = await api('GET', `/api/admin/${moduleKey}/${id}`);
      record = { ...original };
    }
    const isNew = !original;

    const form = el('form', 'form');
    form.addEventListener('submit', (e) => e.preventDefault());
    const errors = {};

    for (const def of defs) {
      const field = el('div', 'field');
      const label = el('label');
      label.append(el('span', def.required ? 'req' : null, def.label));
      field.append(label);
      if (def.hint) field.append(el('div', 'field-hint', def.hint));
      const errP = el('p', 'field-error');
      errP.hidden = true;
      field.append(errP);
      const setErr = (msg) => {
        errP.textContent = msg || '';
        errP.hidden = !msg;
      };
      errors[def.key] = setErr;

      if (def.default !== undefined && record[def.key] === undefined) record[def.key] = def.default;

      const control = buildControl(def, record, setErr);
      field.append(control);
      form.append(field);
    }

    const actions = el('div', 'form-actions');
    const status = el('span', 'status', '');
    const save = el('button', 'btn btn--primary', '保存');
    save.type = 'submit';
    form.addEventListener('submit', saveHandler);
    async function saveHandler(e) {
      e.preventDefault();
      save.disabled = true;
      status.textContent = '保存中…';
      try {
        const body = collectBody(defs, record);
        if (id) {
          await api('PUT', `/api/admin/${moduleKey}/${id}`, body);
        } else {
          const created = await api('POST', `/api/admin/${moduleKey}`, body);
          location.hash = `#/${moduleKey}/${created.id}`;
          return;
        }
        status.textContent = '已保存';
        toast('已保存');
      } catch (e2) {
        status.textContent = '';
        toast(e2.message);
        for (const [k, msg] of Object.entries(e2.fields || {})) {
          if (errors[k]) errors[k](msg);
        }
      } finally {
        save.disabled = false;
      }
    }
    actions.append(save, status);
    if (original) {
      const pub = el('button', 'btn', record.isPublished ? '下架' : '上架');
      pub.type = 'button';
      pub.addEventListener('click', async () => {
        try {
          const action = record.isPublished ? 'unpublish' : 'publish';
          const result = await api('POST', `/api/admin/${moduleKey}/${id}/${action}`);
          record.isPublished = result.isPublished;
          pub.textContent = result.isPublished ? '下架' : '上架';
          status.textContent = result.isPublished ? '已上架，网站可见' : '已下架，网站不再显示';
          toast(result.isPublished ? '已上架' : '已下架');
        } catch (e2) { toast(e2.message); }
      });
      actions.append(pub);
      // 预览（仅已上架有效）
      if (moduleKey === 'news') {
        const preview = el('button', 'btn', '预览');
        preview.type = 'button';
        preview.addEventListener('click', () => {
          if (record.isPublished) {
            window.open(`/news-detail.html?id=${encodeURIComponent(record.slug)}`, '_blank');
          } else {
            toast('上架后可在网站查看');
          }
        });
        actions.append(preview);
      }
    }
    form.append(actions);
    view.append(form);
    formState.blocksEditor = formState.blocksEditor || null;
  }

  /**
   * 收集表单体。record 中的 lines/paragraphs/pairs 字段可能是两种状态：
   * 控件 input 后同步的字符串（用户已编辑），或既有记录的数组（未触碰）。
   * 统一兼容，避免数组未编辑时保存抛 TypeError。
   */
  function collectBody(defs, record) {
    const body = {};
    for (const def of defs) {
      const v = record[def.key];
      switch (def.type) {
        case 'checkbox': body[def.key] = !!v; break;
        case 'number': body[def.key] = v === '' || v === null || v === undefined ? null : Number(v); break;
        case 'lines': {
          const text = Array.isArray(v) ? v.join('\n') : String(v || '');
          body[def.key] = text.split('\n').map((s) => s.trim()).filter(Boolean);
          break;
        }
        case 'paragraphs': {
          const text = Array.isArray(v) ? v.join('\n\n') : String(v || '');
          body[def.key] = text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
          break;
        }
        // pairs 控件 input/add/delete 后 record[def.key] 已是 [[a,b]] 数组
        case 'pairs': body[def.key] = Array.isArray(v) ? v : []; break;
        case 'blocks': body[def.key] = formState.blocksEditor ? formState.blocksEditor.getBlocks() : []; break;
        default: body[def.key] = v === undefined ? '' : v;
      }
    }
    return body;
  }

  function pairRowsOf(container) {
    if (!container) return [];
    const rows = [];
    container.querySelectorAll('.pair-row').forEach((row) => {
      const a = row.querySelector('.pair-a').value.trim();
      const b = row.querySelector('.pair-b').value.trim();
      if (a && b) rows.push([a, b]);
    });
    return rows;
  }

  function buildControl(def, record, setErr) {
    const v = record[def.key];
    switch (def.type) {
      case 'text': {
        const input = el('input');
        input.type = 'text';
        input.value = v == null ? '' : v;
        input.addEventListener('input', () => { record[def.key] = input.value; });
        return input;
      }
      case 'date': {
        const input = el('input');
        input.type = 'date';
        input.value = v || '';
        input.addEventListener('input', () => { record[def.key] = input.value; });
        return input;
      }
      case 'number': {
        const input = el('input');
        input.type = 'number';
        input.value = v == null ? '' : v;
        input.addEventListener('input', () => { record[def.key] = input.value; });
        return input;
      }
      case 'checkbox': {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = !!v;
        input.addEventListener('change', () => { record[def.key] = input.checked; });
        return input;
      }
      case 'textarea': {
        const ta = el('textarea', def.tall ? 'tall' : null);
        ta.value = v == null ? '' : v;
        ta.addEventListener('input', () => { record[def.key] = ta.value; });
        return ta;
      }
      case 'lines': case 'paragraphs': {
        const wrap = el('div', 'lines');
        const ta = el('textarea');
        ta.value = Array.isArray(v) ? v.join(def.type === 'lines' ? '\n' : '\n\n') : '';
        ta.placeholder = def.type === 'lines' ? '一行一项' : '段落之间空一行';
        ta.addEventListener('input', () => { record[def.key] = ta.value; });
        record['__control_' + def.key] = ta;
        wrap.append(ta);
        return wrap;
      }
      case 'pairs': {
        const wrap = el('div', 'pairs');
        const table = el('table', 'pairs-table');
        const renderRows = (pairs) => {
          table.textContent = '';
          (pairs.length ? pairs : [['', '']]).forEach(([a, b], idx) => {
            const row = el('tr', 'pair-row');
            const tdA = el('td');
            const inputA = el('input', 'pair-a');
            inputA.value = a || '';
            inputA.placeholder = '名称';
            inputA.addEventListener('input', () => { record[def.key] = pairRowsOf(wrap); });
            tdA.append(inputA);
            const tdB = el('td');
            const inputB = el('input', 'pair-b');
            inputB.value = b || '';
            inputB.placeholder = '内容';
            inputB.addEventListener('input', () => { record[def.key] = pairRowsOf(wrap); });
            tdB.append(inputB);
            const tdOps = el('td');
            const del = el('button', 'btn btn--small btn--danger', '✕');
            del.type = 'button';
            del.addEventListener('click', () => {
              if (table.querySelectorAll('.pair-row').length <= 1) { inputA.value = ''; inputB.value = ''; record[def.key] = []; return; }
              row.remove();
              record[def.key] = pairRowsOf(wrap);
            });
            tdOps.append(del);
            row.append(tdA, tdB, tdOps);
            table.append(row);
          });
          const addRow = el('tr');
          const td = el('td');
          td.colSpan = 3;
          const add = el('button', 'btn btn--small', '＋ 增加一行');
          add.type = 'button';
          add.addEventListener('click', () => {
            record[def.key] = pairRowsOf(wrap);
            renderRows([...pairRowsOf(wrap), ['', '']]);
          });
          td.append(add);
          addRow.append(td);
          table.append(addRow);
        };
        // 初始化：直接保存数组（此处 table 尚未 append 进 wrap，不能读 DOM）
        record[def.key] = Array.isArray(v) ? v : [];
        renderRows(record[def.key]);
        wrap.append(table);
        return wrap;
      }
      case 'image': {
        return imageControl(def, record, setErr, false);
      }
      case 'images': {
        return imagesControl(def, record);
      }
      case 'video': {
        return videoControl(def, record, setErr);
      }
      case 'multiselect': {
        const wrap = el('div', 'multiselect');
        const list = el('div');
        const addSel = el('select');
        addSel.append(el('option', null, '＋ 选择添加'));
        wrap.append(list, addSel);
        const items = Array.isArray(v) ? [...v] : [];
        record[def.key] = items;
        let options = [];
        const renderList = () => {
          list.textContent = '';
          items.forEach((id, idx) => {
            const opt = options.find((o) => o.id === id);
            const row = el('div', 'item');
            row.append(el('span', null, opt ? opt[def.labelKey] : `#${id}`));
            const up = el('button', 'btn btn--small', '↑');
            up.type = 'button';
            up.disabled = idx === 0;
            up.addEventListener('click', () => {
              [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
              renderList();
            });
            const down = el('button', 'btn btn--small', '↓');
            down.type = 'button';
            down.disabled = idx === items.length - 1;
            down.addEventListener('click', () => {
              [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
              renderList();
            });
            const del = el('button', 'btn btn--small btn--danger', '✕');
            del.type = 'button';
            del.addEventListener('click', () => {
              items.splice(idx, 1);
              renderList();
            });
            row.append(up, down, del);
            list.append(row);
          });
          addSel.textContent = '';
          addSel.append(el('option', null, '＋ 选择添加'));
          for (const o of options) {
            if (items.includes(o.id)) continue;
            const opt = el('option', null, o[def.labelKey]);
            opt.value = o.id;
            addSel.append(opt);
          }
        };
        addSel.addEventListener('change', () => {
          if (!addSel.value) return;
          items.push(Number(addSel.value));
          addSel.value = '';
          renderList();
        });
        // 加载选项
        api('GET', `/api/admin/${def.source}?pageSize=100&status=all`)
          .then((data) => { options = data.items; renderList(); })
          .catch((e) => setErr(e.message));
        return wrap;
      }
      case 'blocks': {
        const wrap = el('div');
        const editor = window.BlocksEditor.mount(wrap, Array.isArray(v) ? v : [], { pickImage });
        formState.blocksEditor = editor;
        return wrap;
      }
      default: {
        return el('div', 'field-hint', `未知控件：${def.type}`);
      }
    }
  }

  function imageControl(def, record, setErr, multi) {
    const wrap = el('div', 'image-field');
    const imgBox = el('div');
    const renderImg = (url) => {
      imgBox.textContent = '';
      if (url) {
        const img = el('img');
        img.src = url;
        img.alt = def.label;
        imgBox.append(img);
      } else {
        imgBox.append(el('div', 'none', '未设置'));
      }
    };
    renderImg(record[def.key]);
    const btns = el('div');
    const uploadBtn = el('button', 'btn', '上传');
    uploadBtn.type = 'button';
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/jpeg,image/png,image/webp';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        const media = await uploadFile(file, 'image', (msg) => { hint.textContent = msg; });
        record[def.key] = media.url;
        renderImg(media.url);
        hint.textContent = '';
        setErr('');
      } catch (e) { setErr(e.message); hint.textContent = ''; }
      fileInput.value = '';
    });
    uploadBtn.addEventListener('click', () => fileInput.click());
    const pickBtn = el('button', 'btn', '从图库选择');
    pickBtn.type = 'button';
    pickBtn.addEventListener('click', async () => {
      const picked = await pickImage();
      if (picked && picked.url) {
        record[def.key] = picked.url;
        renderImg(picked.url);
        setErr('');
      }
    });
    const hint = el('div', 'upload-progress');
    btns.append(uploadBtn, pickBtn, hint, fileInput);
    wrap.append(imgBox, btns);
    return wrap;
  }

  function imagesControl(def, record) {
    const wrap = el('div');
    const urls = Array.isArray(record[def.key]) ? [...record[def.key]] : [];
    record[def.key] = urls;
    const grid = el('div', 'media-grid');
    const render = () => {
      grid.textContent = '';
      urls.forEach((url, i) => {
        const card = el('div', 'media-card');
        const img = el('img');
        img.src = url;
        img.alt = def.label;
        const del = el('button', 'btn btn--small btn--danger', '移除');
        del.type = 'button';
        del.addEventListener('click', () => { urls.splice(i, 1); record[def.key] = urls; render(); });
        const up = el('button', 'btn btn--small', '↑');
        up.type = 'button';
        up.disabled = i === 0;
        up.addEventListener('click', () => { [urls[i - 1], urls[i]] = [urls[i], urls[i - 1]]; record[def.key] = urls; render(); });
        card.append(img, del, up);
        grid.append(card);
      });
    };
    render();
    const btns = el('div', 'toolbar');
    const upBtn = el('button', 'btn', '＋ 上传图片');
    upBtn.type = 'button';
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/jpeg,image/png,image/webp';
    fileInput.multiple = true;
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      for (const file of fileInput.files) {
        try {
          const media = await uploadFile(file, 'image');
          urls.push(media.url);
        } catch (e) { toast(e.message); }
      }
      record[def.key] = urls;
      render();
      fileInput.value = '';
    });
    upBtn.addEventListener('click', () => fileInput.click());
    const pickBtn = el('button', 'btn', '＋ 从图库选择');
    pickBtn.type = 'button';
    pickBtn.addEventListener('click', async () => {
      const picked = await pickImage();
      if (picked && picked.url) {
        urls.push(picked.url);
        record[def.key] = urls;
        render();
      }
    });
    btns.append(upBtn, pickBtn, fileInput);
    wrap.append(btns, grid);
    return wrap;
  }

  function videoControl(def, record, setErr) {
    const wrap = el('div');
    const info = el('div', 'field-hint');
    const previewBox = el('div');
    const renderPreview = () => {
      previewBox.textContent = '';
      const url = record[def.key];
      if (url) {
        const video = el('video', 'preview');
        video.controls = true;
        video.preload = 'metadata';
        video.src = url;
        previewBox.append(video);
        info.textContent = `已上传：${url}`;
      } else {
        info.textContent = '尚未上传视频文件（未上传不能上架）';
      }
    };
    renderPreview();
    const btns = el('div', 'toolbar');
    const uploadBtn = el('button', 'btn', '上传 mp4');
    uploadBtn.type = 'button';
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = 'video/mp4';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      const clientError = RULES.checkClientFile(file, 'video');
      if (clientError) { setErr(clientError); fileInput.value = ''; return; }
      setErr('');
      // 前端读时长
      const duration = await readVideoDuration(file);
      try {
        const media = await uploadFile(file, 'video', (msg) => { info.textContent = msg; });
        record[def.key] = media.url;
        if (duration && (record.durationSec == null || record.durationSec === '')) {
          record.durationSec = duration;
          const numInput = wrap.closest('.form').querySelector('input[type=number]');
          if (numInput) numInput.value = duration;
        }
        renderPreview();
      } catch (e) { setErr(e.message); }
      fileInput.value = '';
    });
    uploadBtn.addEventListener('click', () => fileInput.click());
    btns.append(uploadBtn, fileInput);
    wrap.append(btns, info, previewBox);
    return wrap;
  }

  // ---------- 素材页 ----------
  async function renderMedia() {
    view.textContent = '';
    const title = el('div', 'page-title');
    title.append(el('h1', null, '图片素材库'));
    view.append(title);

    const mediaState = { kind: 'image', page: 1, q: '' };
    const tabs = el('div', 'media-tabs');
    const tabImg = el('button', 'btn btn--primary', '图片');
    const tabVideo = el('button', 'btn', '视频');
    const renderTabs = () => {
      tabImg.className = mediaState.kind === 'image' ? 'btn btn--primary' : 'btn';
      tabVideo.className = mediaState.kind === 'video' ? 'btn btn--primary' : 'btn';
    };
    tabImg.addEventListener('click', () => { mediaState.kind = 'image'; mediaState.page = 1; renderTabs(); load(); });
    tabVideo.addEventListener('click', () => { mediaState.kind = 'video'; mediaState.page = 1; renderTabs(); load(); });
    tabs.append(tabImg, tabVideo);

    const toolbar = el('div', 'toolbar');
    const search = el('input');
    search.type = 'text';
    search.placeholder = '搜索文件名 / 说明';
    const searchBtn = el('button', 'btn', '搜索');
    searchBtn.type = 'button';
    searchBtn.addEventListener('click', () => { mediaState.q = search.value.trim(); mediaState.page = 1; load(); });
    const uploadBtn = el('button', 'btn btn--primary', '＋ 上传');
    uploadBtn.type = 'button';
    const fileInput = el('input');
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      try {
        await uploadFile(file, mediaState.kind);
        load();
      } catch (e) { toast(e.message); }
      fileInput.value = '';
    });
    uploadBtn.addEventListener('click', () => {
      fileInput.accept = mediaState.kind === 'image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4';
      fileInput.click();
    });
    toolbar.append(search, searchBtn, uploadBtn, fileInput);

    const grid = el('div', 'media-grid');
    const pager = el('div', 'pager');

    const load = async () => {
      grid.textContent = '';
      const q = encodeURIComponent(mediaState.q);
      const data = await api('GET', `/api/admin/media?kind=${mediaState.kind}&page=${mediaState.page}&pageSize=24${q ? `&q=${q}` : ''}`);
      for (const item of data.items) {
        const card = el('div', 'media-card');
        if (item.kind === 'image') {
          const img = el('img');
          img.src = item.url;
          img.alt = item.alt || item.originalName;
          card.append(img);
        } else {
          const badge = el('div', 'video-badge', `🎬 ${item.originalName || item.url}（${(item.sizeBytes / 1024 / 1024).toFixed(1)}MB）`);
          card.append(badge);
        }
        const altRow = el('div', 'toolbar');
        const altInput = el('input');
        altInput.type = 'text';
        altInput.value = item.alt || '';
        altInput.placeholder = '说明（alt）';
        const saveAlt = el('button', 'btn btn--small', '保存');
        saveAlt.type = 'button';
        saveAlt.addEventListener('click', async () => {
          try {
            await api('PATCH', `/api/admin/media/${item.id}`, { alt: altInput.value.trim() });
            toast('已保存');
          } catch (e) { toast(e.message); }
        });
        altRow.append(altInput, saveAlt);
        const ops = el('div', 'row-actions');
        const usage = el('button', 'btn btn--small', '查看引用');
        usage.type = 'button';
        usage.addEventListener('click', async () => {
          const usages = await api('GET', `/api/admin/media/${item.id}/usages`);
          const box = el('div');
          if (usages.length === 0) box.append(el('p', null, '当前没有被引用。'));
          for (const u of usages) box.append(el('p', null, `${MODULES[u.module] ? MODULES[u.module].name : u.module} · ${u.title || '#' + u.id}`));
          modal('引用情况', box);
        });
        const del = el('button', 'btn btn--small btn--danger', '删除');
        del.type = 'button';
        del.addEventListener('click', async () => {
          if (!window.confirm('确定删除该素材？（被引用时会被拒绝）')) return;
          try {
            await api('DELETE', `/api/admin/media/${item.id}`);
            load();
          } catch (e) {
            const box = el('div');
            box.append(el('p', null, e.message));
            for (const u of e.usages || []) {
              box.append(el('p', null, `${MODULES[u.module] ? MODULES[u.module].name : u.module} · ${u.title || '#' + u.id}`));
            }
            modal('无法删除', box);
          }
        });
        ops.append(usage, del);
        card.append(altRow, ops, el('div', 'meta', item.originalName || item.url));
        grid.append(card);
      }
      pager.textContent = '';
      const prev = el('button', 'btn btn--small', '上一页');
      prev.type = 'button';
      prev.disabled = mediaState.page <= 1;
      prev.addEventListener('click', () => { mediaState.page--; load(); });
      const next = el('button', 'btn btn--small', '下一页');
      next.type = 'button';
      next.disabled = mediaState.page * 24 >= data.total;
      next.addEventListener('click', () => { mediaState.page++; load(); });
      pager.append(prev, el('span', null, `共 ${data.total} 个`), next);
    };

    view.append(tabs, toolbar, grid, pager);
    load();
  }

  // ---------- 用户管理 / 日志（admin） ----------
  async function renderUsers() {
    view.textContent = '';
    const title = el('div', 'page-title');
    title.append(el('h1', null, '账号管理'));
    const add = el('button', 'btn btn--primary', '＋ 新建账号');
    add.type = 'button';
    add.addEventListener('click', createUserDialog);
    title.append(add);
    view.append(title);
    const data = await api('GET', '/api/admin/users?pageSize=100');
    const table = el('table', 'list');
    const thead = el('thead');
    const trh = el('tr');
    ['用户名', '显示名', '角色', '状态', '最近登录', '操作'].forEach((h) => trh.append(el('th', null, h)));
    thead.append(trh);
    const tbody = el('tbody');
    for (const u of data.items) {
      const tr = el('tr');
      tr.append(el('td', null, u.username), el('td', null, u.displayName || '–'), el('td', null, u.role));
      const tdStatus = el('td');
      tdStatus.append(el('span', u.isActive ? 'badge badge--on' : 'badge badge--off', u.isActive ? '启用' : '停用'));
      tr.append(tdStatus, el('td', null, fmtDate(u.lastLoginAt)));
      const tdOps = el('td');
      const ops = el('div', 'row-actions');
      const edit = el('button', 'btn btn--small', '编辑');
      edit.type = 'button';
      edit.addEventListener('click', () => editUserDialog(u));
      ops.append(edit);
      tdOps.append(ops);
      tr.append(tdOps);
      tbody.append(tr);
    }
    table.append(thead, tbody);
    view.append(table);
  }

  function userFormDialog(user) {
    const wrap = el('div', 'form');
    const fields = {};
    const mkInput = (labelText, name, value, type) => {
      const field = el('div', 'field');
      field.append(el('label', null, `${labelText}：`));
      const input = el('input');
      input.type = type || 'text';
      input.value = value == null ? '' : value;
      field.append(input);
      fields[name] = input;
      wrap.append(field);
    };
    if (!user) mkInput('用户名（3–32 位小写字母/数字/下划线）', 'username', '');
    mkInput('显示名', 'displayName', user ? user.displayName : '');
    if (!user) {
      const field = el('div', 'field');
      field.append(el('label', null, '角色：'));
      const sel = el('select');
      const o1 = el('option', null, 'editor');
      o1.value = 'editor';
      const o2 = el('option', null, 'admin');
      o2.value = 'admin';
      sel.append(o1, o2);
      field.append(sel);
      fields.role = sel;
      wrap.append(field);
    }
    mkInput(user ? '新密码（留空则不改）' : '初始密码（≥10 位，含字母和数字）', 'password', '', 'password');
    if (user) {
      const field = el('div', 'field');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = user.isActive;
      field.append(cb, el('span', null, ' 启用'));
      fields.isActive = cb;
      wrap.append(field);
    }
    const actions = el('div', 'form-actions');
    const submit = el('button', 'btn btn--primary', '保存');
    submit.type = 'button';
    submit.addEventListener('click', async () => {
      try {
        if (user) {
          const body = { displayName: fields.displayName.value.trim(), isActive: fields.isActive.checked };
          if (fields.password.value) body.password = fields.password.value;
          await api('PUT', `/api/admin/users/${user.id}`, body);
        } else {
          await api('POST', '/api/admin/users', {
            username: fields.username.value.trim(),
            displayName: fields.displayName.value.trim(),
            role: fields.role.value,
            password: fields.password.value
          });
        }
        mask.remove();
        renderUsers();
      } catch (e) { toast(e.message); }
    });
    actions.append(submit);
    wrap.append(actions);
    const mask = modal(user ? `编辑账号：${user.username}` : '新建账号', wrap);
    return mask;
  }

  function createUserDialog() { userFormDialog(null); }
  function editUserDialog(user) { userFormDialog(user); }

  async function renderLogs() {
    view.textContent = '';
    const title = el('div', 'page-title');
    title.append(el('h1', null, '操作日志'));
    view.append(title);
    const data = await api('GET', '/api/admin/audit-logs?pageSize=100');
    const table = el('table', 'list');
    const thead = el('thead');
    const trh = el('tr');
    ['时间', '用户', '动作', '对象', '摘要', 'IP'].forEach((h) => trh.append(el('th', null, h)));
    thead.append(trh);
    const tbody = el('tbody');
    for (const log of data.items) {
      const tr = el('tr');
      tr.append(el('td', null, fmtDate(log.createdAt)), el('td', null, log.username || '–'),
        el('td', null, log.action), el('td', null, log.entity + (log.entityId ? `#${log.entityId}` : '')),
        el('td', null, log.detail && log.detail.title ? log.detail.title : ''),
        el('td', null, log.ip || ''));
      tbody.append(tr);
    }
    table.append(thead, tbody);
    view.append(table);
  }

  // ---------- 修改密码 / 退出 ----------
  function passwordDialog() {
    const wrap = el('div', 'form');
    const oldP = el('input');
    oldP.type = 'password';
    oldP.placeholder = '原密码';
    const newP = el('input');
    newP.type = 'password';
    newP.placeholder = '新密码（≥10 位，含字母和数字）';
    const p = el('div', 'field');
    p.append(oldP);
    const p2 = el('div', 'field');
    p2.append(newP);
    const actions = el('div', 'form-actions');
    const submit = el('button', 'btn btn--primary', '修改密码');
    submit.type = 'button';
    submit.addEventListener('click', async () => {
      try {
        await api('POST', '/api/admin/auth/password', { oldPassword: oldP.value, newPassword: newP.value });
        mask.remove();
        toast('密码已修改');
      } catch (e) { toast(e.message); }
    });
    actions.append(submit);
    wrap.append(p, p2, actions);
    const mask = modal('修改密码', wrap);
  }

  // ---------- 路由 ----------
  let currentUser = null;

  function route() {
    const hash = location.hash || '#/teachers';
    const parts = hash.replace(/^#\//, '').split('/').filter(Boolean);
    const key = parts[0] || 'teachers';
    document.querySelectorAll('#side-nav a').forEach((a) => {
      a.classList.toggle('active', a.getAttribute('href') === `#/${key}`);
    });
    formState.blocksEditor = null;
    if (MODULES[key]) {
      if (parts[1] === 'new') renderForm(key, null);
      else if (parts[1] && /^\d+$/.test(parts[1])) renderForm(key, parts[1]);
      else renderList(key);
    } else if (key === 'media') {
      renderMedia();
    } else if (key === 'users') {
      if (currentUser && currentUser.role === 'admin') renderUsers();
      else view.textContent = '权限不足';
    } else if (key === 'logs') {
      if (currentUser && currentUser.role === 'admin') renderLogs();
      else view.textContent = '权限不足';
    } else {
      renderList('teachers');
    }
  }

  async function init() {
    try {
      const res = await fetch('/api/admin/auth/me', { credentials: 'same-origin' });
      if (res.status !== 200) {
        window.location.href = '/admin/login.html';
        return;
      }
      const body = await res.json();
      currentUser = body.user;
    } catch {
      window.location.href = '/admin/login.html';
      return;
    }
    document.getElementById('current-user').textContent = `${currentUser.displayName || currentUser.username}（${currentUser.role}）`;
    if (currentUser.role !== 'admin') {
      document.querySelectorAll('[data-admin-only]').forEach((n) => n.remove());
    }
    document.getElementById('btn-password').addEventListener('click', passwordDialog);
    document.getElementById('btn-logout').addEventListener('click', async () => {
      try {
        await fetch('/api/admin/auth/logout', { method: 'POST', headers: { 'X-BSLR-Admin': '1' }, credentials: 'same-origin' });
      } catch { /* ignore */ }
      window.location.href = '/admin/login.html';
    });
    window.addEventListener('hashchange', route);
    route();
  }

  init();
})();
