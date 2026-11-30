/* ==========================================================================
   北深朗润官网 - 数据渲染脚本
   零依赖原生 JS。读取 assets/data/*.js 写入的 window.BSLR_DATA，渲染讲师、新闻、
   案例、课程、资质的列表与详情。以后接后台时，只需让 window.BSLR_DATA 改由接口
   数据填充（字段保持一致），本文件无需改动。
   页面通过 <body data-page="xxx"> 声明类型；容器通过 data-render="xxx" 标记。
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.BSLR_DATA || {};
  var SITE = 'https://www.langrunai.cn/';
  var NEWS_PAGE_SIZE = 6;   // 新闻每页条数
  var TEAM_INITIAL = 3;     // 专家及讲师团队默认显示人数
  var QUAL_INITIAL = 3;     // 首页资质默认显示项数

  /* ---------- 工具函数 ---------- */
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function list(name) {
    return Array.isArray(DATA[name]) ? DATA[name].slice() : [];
  }

  function byOrder(a, b) {
    return (a.order || 0) - (b.order || 0);
  }

  function byDateDesc(a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  }

  function find(items, id) {
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) {
        return items[i];
      }
    }
    return null;
  }

  function param(name) {
    var match = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.search);
    return match ? decodeURIComponent(match[1].replace(/\+/g, ' ')) : '';
  }

  function dateText(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
    return m ? m[1] + ' 年 ' + Number(m[2]) + ' 月 ' + Number(m[3]) + ' 日' : esc(date);
  }

  function slots(name) {
    return document.querySelectorAll('[data-render="' + name + '"]');
  }

  function fill(name, html) {
    var nodes = slots(name);
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].innerHTML = html;
    }
    return nodes;
  }

  function checks(items) {
    if (!items || !items.length) {
      return '';
    }
    return '<ul class="checks">' + items.map(function (x) {
      return '<li>' + esc(x) + '</li>';
    }).join('') + '</ul>';
  }

  function tags(items) {
    if (!items || !items.length) {
      return '';
    }
    return '<ul class="tag-list">' + items.map(function (x) {
      return '<li class="tag">' + esc(x) + '</li>';
    }).join('') + '</ul>';
  }

  /** 详情页：更新标题、描述、canonical、og 信息 */
  function setMeta(title, description, path) {
    document.title = title + ' - 北深朗润';
    var pairs = [
      ['meta[name="description"]', description],
      ['meta[property="og:title"]', document.title],
      ['meta[name="twitter:title"]', document.title],
      ['meta[property="og:description"]', description],
      ['meta[name="twitter:description"]', description]
    ];
    pairs.forEach(function (pair) {
      var el = document.querySelector(pair[0]);
      if (el && pair[1]) {
        el.setAttribute('content', pair[1]);
      }
    });
    var url = SITE + path;
    var canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', url);
    }
    var ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) {
      ogUrl.setAttribute('content', url);
    }
  }

  function setText(selector, text) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = text;
    }
  }

  function notFound(message, backHref, backLabel) {
    setText('[data-slot="title"]', message);
    setText('[data-slot="subtitle"]', '该内容可能已下线或链接有误。');
    fill('detail', '<div class="empty-note"><a class="btn btn--solid" href="' + backHref + '">' + esc(backLabel) + '</a></div>');
    document.title = message + ' - 北深朗润';
    var robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.appendChild(robots);
  }

  /** 展开全部 / 收起：切换容器内 [data-extra] 元素 */
  function bindToggle(button, container, openLabel, closeLabel) {
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') !== 'true';
      var extras = container.querySelectorAll('[data-extra]');
      for (var i = 0; i < extras.length; i++) {
        extras[i].hidden = !open;
      }
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
      button.textContent = open ? closeLabel : openLabel;
      if (!open) {
        container.scrollIntoView({ block: 'start' });
      }
    });
  }

  /* ---------- 卡片模板 ---------- */
  function newsCard(n) {
    var href = 'news-detail.html?id=' + encodeURIComponent(n.id);
    return '<article class="card card--media">' +
      '<a class="card--link" href="' + href + '">' +
      '<div class="card__media"><img src="' + esc(n.cover) + '" alt="' + esc(n.title) + '" loading="lazy" decoding="async" width="1200" height="675">' +
      (n.category ? '<span class="card__badge">' + esc(n.category) + '</span>' : '') + '</div>' +
      '<div class="card__body">' +
      '<p class="card__meta"><time datetime="' + esc(n.date) + '">' + dateText(n.date) + '</time></p>' +
      '<h3 class="card__title clamp-2">' + esc(n.title) + '</h3>' +
      '<p class="clamp-3">' + esc(n.summary) + '</p>' +
      '<span class="text-link">阅读全文 →</span>' +
      '</div></a></article>';
  }

  function caseCard(c, headingTag) {
    var h = headingTag || 'h3';
    return '<article class="card card--media">' +
      '<a class="card--link" href="case.html?id=' + encodeURIComponent(c.id) + '">' +
      '<div class="card__media card__media--wide"><img src="' + esc(c.image) + '" alt="' + esc(c.title) + '" loading="lazy" decoding="async" width="1200" height="399">' +
      '<span class="card__badge">应用案例示意 · ' + esc(c.no) + '</span></div>' +
      '<div class="card__body">' +
      '<p class="card__meta">' + esc(c.industry) + '</p>' +
      '<' + h + ' class="card__title">' + esc(c.title) + '</' + h + '>' +
      '<p class="clamp-3">' + esc(c.summary) + '</p>' +
      '<span class="text-link">查看案例 →</span>' +
      '</div></a></article>';
  }

  function courseCard(c, team) {
    var teacher = (c.teacherIds || []).map(function (id) { return find(team, id); }).filter(Boolean)[0];
    return '<article class="card card--media">' +
      '<a class="card--link" href="course.html?id=' + encodeURIComponent(c.id) + '">' +
      '<div class="card__media"><img src="' + esc(c.cover) + '" alt="' + esc(c.name) + '" loading="lazy" decoding="async" width="1200" height="675">' +
      (c.category ? '<span class="card__badge">' + esc(c.category) + '</span>' : '') + '</div>' +
      '<div class="card__body">' +
      '<h3 class="card__title">' + esc(c.name) + '</h3>' +
      '<p class="clamp-3">' + esc(c.intro) + '</p>' +
      (c.audience ? '<p class="card__meta">适合人群：' + esc(c.audience) + '</p>' : '') +
      (teacher ? '<p class="card__meta">授课讲师：' + esc(teacher.name) + '</p>' : '') +
      '<span class="text-link">查看课程内容 →</span>' +
      '</div></a></article>';
  }

  function personCard(p, extra) {
    return '<article class="card person"' + (extra ? ' data-extra hidden' : '') + '>' +
      '<a class="card--link" href="teacher.html?id=' + encodeURIComponent(p.id) + '">' +
      '<img class="person__photo" src="' + esc(p.photo) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async" width="480" height="480">' +
      (p.role ? '<span class="tag person__role">' + esc(p.role) + '</span>' : '') +
      '<h3 class="card__title">' + esc(p.name) + '</h3>' +
      (p.tagline ? '<p>' + esc(p.tagline) + '</p>' : '') +
      (p.highlights && p.highlights.length ? '<div class="mt-4">' + checks(p.highlights) + '</div>' : '') +
      '<span class="text-link">查看讲师介绍 →</span>' +
      '</a></article>';
  }

  /* ---------- 首页 ---------- */
  function renderHome() {
    var news = list('news').sort(byDateDesc).slice(0, 3);
    fill('home-news', news.length ? news.map(newsCard).join('') : '<p class="empty-note">暂无动态</p>');

    var cases = list('cases').sort(byOrder);
    var featured = cases.filter(function (c) { return c.featured; });
    var picks = featured.concat(cases.filter(function (c) { return !c.featured; })).slice(0, 3);
    fill('home-cases', picks.map(function (c) { return caseCard(c); }).join(''));

    renderQualifications();
  }

  function renderQualifications() {
    var nodes = slots('qualifications');
    if (!nodes.length) {
      return;
    }
    var items = list('qualifications').sort(function (a, b) {
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || byOrder(a, b);
    });
    var grid = nodes[0];
    grid.innerHTML = items.map(function (q, i) {
      var extra = i >= QUAL_INITIAL;
      return '<article class="card card--media qual-card"' + (extra ? ' data-extra hidden' : '') + '>' +
        '<button type="button" data-zoom="' + esc(q.image) + '" data-zoom-title="' + esc(q.title) + '" aria-label="放大查看：' + esc(q.title) + '">' +
        '<span class="card__media"><img src="' + esc(q.image) + '" alt="' + esc(q.title) + '" loading="lazy" decoding="async"><span class="zoom-mark" aria-hidden="true">+</span></span>' +
        '</button>' +
        '<div class="card__body"><h3 class="card__title">' + esc(q.title) + '</h3><p>' + esc(q.description) + '</p></div>' +
        '</article>';
    }).join('');

    var more = document.querySelector('[data-qual-toggle]');
    if (more) {
      if (items.length > QUAL_INITIAL) {
        var openLabel = '查看全部资质（共 ' + items.length + ' 项）';
        more.textContent = openLabel;
        more.hidden = false;
        bindToggle(more, grid, openLabel, '收起全部资质');
      } else {
        more.hidden = true;
      }
    }
    bindLightbox(grid);
  }

  /** 资质放大：原生 <dialog>；不支持 dialog 时直接打开图片 */
  function bindLightbox(scope) {
    var dialog = document.querySelector('[data-lightbox]');
    scope.addEventListener('click', function (event) {
      var trigger = event.target.closest ? event.target.closest('[data-zoom]') : null;
      if (!trigger) {
        return;
      }
      var src = trigger.getAttribute('data-zoom');
      if (!dialog || typeof dialog.showModal !== 'function') {
        window.open(src, '_blank');
        return;
      }
      dialog.querySelector('[data-lightbox-title]').textContent = trigger.getAttribute('data-zoom-title');
      var img = dialog.querySelector('img');
      img.src = src;
      img.alt = trigger.getAttribute('data-zoom-title');
      dialog.showModal();
    });
    if (dialog && !dialog.hasAttribute('data-bound')) {
      dialog.setAttribute('data-bound', '');
      dialog.querySelector('[data-lightbox-close]').addEventListener('click', function () {
        dialog.close();
      });
      // 点击遮罩关闭
      dialog.addEventListener('click', function (event) {
        if (event.target === dialog) {
          dialog.close();
        }
      });
    }
  }

  /* ---------- AI 课程 ---------- */
  function renderCourses() {
    var team = list('team');
    var courses = list('courses').sort(byOrder);
    var nodes = slots('courses');
    // 课程卡片插在容器最前面；容器里写死的「企业内部团队培训」卡片保留在最后
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].insertAdjacentHTML('afterbegin', courses.map(function (c) { return courseCard(c, team); }).join(''));
    }
  }

  function renderCourseDetail() {
    var team = list('team');
    var c = find(list('courses'), param('id'));
    if (!c) {
      notFound('没有找到这门课程', 'courses.html', '返回 AI 课程');
      return;
    }
    setMeta(c.name, c.summary || c.intro, 'course.html?id=' + encodeURIComponent(c.id));
    setText('[data-slot="title"]', c.name);
    setText('[data-slot="crumb"]', c.name);
    setText('[data-slot="subtitle"]', c.summary || '');
    setText('[data-slot="eyebrow"]', c.category || 'AI 课程');

    var teachers = (c.teacherIds || []).map(function (id) { return find(team, id); }).filter(Boolean);
    var teacherLinks = teachers.map(function (p) {
      return '<a href="teacher.html?id=' + encodeURIComponent(p.id) + '">' + esc(p.name) + '</a>';
    }).join('、') || '—';

    var facts = (c.facts || []).map(function (f) {
      return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>';
    }).join('');

    var outline = (c.outline || []).length
      ? '<ol class="numbered">' + c.outline.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>'
      : '<p>课程内容将在开课前确认。</p>';

    var outcomes = (c.outcomes || []).length
      ? '<section class="detail__block"><h2>学完你能做到</h2><ol class="steps steps--3">' + c.outcomes.map(function (o, i) {
        return '<li><span class="step__no">' + (i < 9 ? '0' : '') + (i + 1) + '</span><h3>' + esc(o[0]) + '</h3><p>' + esc(o[1]) + '</p></li>';
      }).join('') + '</ol></section>'
      : '';

    var clips = (c.clips || []).length
      ? '<section class="detail__block"><h2>课程片段</h2><div class="grid">' + c.clips.map(function (v) {
        return '<figure class="card card--media"><div class="card__media"><img src="' + esc(v.cover) + '" alt="' + esc(v.title) + '" loading="lazy" decoding="async" width="1200" height="675"></div>' +
          '<figcaption class="card__body"><p class="card__title">' + esc(v.title) + '</p></figcaption></figure>';
      }).join('') + '</div><p class="cover-note">片段视频暂未上线，此处展示片段封面；如需了解课程内容，欢迎咨询。</p></section>'
      : '';

    var teacherCards = teachers.length
      ? '<section class="detail__block"><h2>授课讲师</h2><div class="grid">' + teachers.map(function (p) { return personCard(p, false); }).join('') + '</div></section>'
      : '';

    fill('detail',
      '<div class="detail">' +
      '<div class="detail__main">' +
      '<img class="detail__cover" src="' + esc(c.cover) + '" alt="' + esc(c.name) + '" width="1200" height="675">' +
      '<section class="detail__block mt-8"><h2>课程介绍</h2><p>' + esc(c.intro) + '</p>' +
      '<ul class="checks mt-4"><li>适合人群：' + esc(c.audience || '—') + '</li><li>授课讲师：' + teacherLinks + '</li></ul></section>' +
      '<section class="detail__block"><h2>课程大纲</h2>' + outline + '</section>' +
      outcomes + clips + teacherCards +
      '</div>' +
      '<aside class="detail__aside"><div class="aside-card"><h2>课程信息</h2><dl>' + facts +
      '<div><dt>授课讲师</dt><dd>' + teacherLinks + '</dd></div></dl>' +
      '<a class="btn btn--solid" href="contact.html?service=training">咨询课程安排</a>' +
      '<p class="form__hint">围绕课程内容，交流适合您的学习与培训安排。</p>' +
      '</div></aside>' +
      '</div>');
  }

  /* ---------- 专家及讲师团队 ---------- */
  function renderTeam() {
    var nodes = slots('team');
    if (!nodes.length) {
      return;
    }
    var team = list('team').sort(byOrder);
    var grid = nodes[0];
    grid.innerHTML = team.map(function (p, i) { return personCard(p, i >= TEAM_INITIAL); }).join('');
    var button = document.querySelector('[data-team-toggle]');
    if (button) {
      if (team.length > TEAM_INITIAL) {
        var openLabel = '展开全部（共 ' + team.length + ' 位）';
        button.textContent = openLabel;
        button.hidden = false;
        bindToggle(button, grid, openLabel, '收起');
      } else {
        button.hidden = true;
      }
    }
  }

  function renderTeacherDetail() {
    var p = find(list('team'), param('id'));
    if (!p) {
      notFound('没有找到这位讲师', 'team.html', '返回专家及讲师团队');
      return;
    }
    setMeta(p.name, p.tagline || p.role, 'teacher.html?id=' + encodeURIComponent(p.id));
    setText('[data-slot="title"]', p.name);
    setText('[data-slot="crumb"]', p.name);
    setText('[data-slot="subtitle"]', p.tagline || '');
    setText('[data-slot="eyebrow"]', p.role || '专家及讲师');

    var courses = list('courses').filter(function (c) {
      return (c.teacherIds || []).indexOf(p.id) !== -1;
    }).sort(byOrder);
    var team = list('team');

    fill('detail',
      '<div class="detail">' +
      '<div class="detail__main">' +
      (p.bio && p.bio.length ? '<section class="detail__block"><h2>个人简介</h2><div class="prose">' + p.bio.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div></section>' : '') +
      (p.experience && p.experience.length ? '<section class="detail__block"><h2>主要经历</h2>' + checks(p.experience) + '</section>' : '') +
      (courses.length ? '<section class="detail__block"><h2>主讲课程</h2><div class="grid grid--2">' + courses.map(function (c) { return courseCard(c, team); }).join('') + '</div></section>' : '') +
      '</div>' +
      '<aside class="detail__aside"><div class="aside-card person">' +
      '<img class="person__photo" src="' + esc(p.photo) + '" alt="' + esc(p.name) + '" width="480" height="480">' +
      (p.role ? '<span class="tag person__role">' + esc(p.role) + '</span>' : '') +
      '<h2>' + esc(p.name) + '</h2>' +
      (p.highlights && p.highlights.length ? checks(p.highlights) : '') +
      '<a class="btn btn--solid" href="contact.html?service=training">咨询课程安排</a>' +
      '</div></aside>' +
      '</div>');
  }

  /* ---------- 应用案例 ---------- */
  function renderCases() {
    var cases = list('cases').sort(byOrder);
    fill('cases', cases.map(function (c) { return caseCard(c, 'h2'); }).join(''));
  }

  function renderCaseDetail() {
    var cases = list('cases').sort(byOrder);
    var c = find(cases, param('id'));
    if (!c) {
      notFound('没有找到这个案例', 'cases.html', '返回应用案例');
      return;
    }
    var index = cases.indexOf(c);
    var prev = cases[index - 1];
    var next = cases[index + 1];
    setMeta(c.title, c.summary, 'case.html?id=' + encodeURIComponent(c.id));
    setText('[data-slot="title"]', c.title);
    setText('[data-slot="crumb"]', c.title);
    setText('[data-slot="subtitle"]', c.summary);
    setText('[data-slot="eyebrow"]', '应用案例 ' + c.no + ' · ' + c.industry);

    function pager(item, label, cls) {
      return item
        ? '<a class="' + cls + '" href="case.html?id=' + encodeURIComponent(item.id) + '"><small>' + label + '</small>' + esc(item.title) + '</a>'
        : '<span></span>';
    }

    fill('detail',
      '<div class="detail">' +
      '<div class="detail__main">' +
      '<figure><img class="detail__cover" src="' + esc(c.image) + '" alt="' + esc(c.title) + '" width="1200" height="399">' +
      '<figcaption class="cover-note">应用案例示意图 · ' + esc(c.industry) + '</figcaption></figure>' +
      (c.highlight ? '<p class="quote mt-6">' + esc(c.highlight) + '</p>' : '') +
      '<section class="detail__block mt-8"><p class="eyebrow">实施过程</p>' +
      '<ol class="steps steps--1">' +
      '<li><span class="step__no">01</span><h3>业务问题</h3><p>' + esc(c.problem) + '</p></li>' +
      '<li><span class="step__no">02</span><h3>应用方式</h3><ol class="numbered">' + (c.steps || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></li>' +
      '<li><span class="step__no">03</span><h3>人员分工</h3><p>' + esc(c.people) + '</p></li>' +
      '</ol></section>' +
      '</div>' +
      '<aside class="detail__aside"><div class="aside-card"><h2>案例概览</h2><dl>' +
      '<div><dt>行业</dt><dd>' + esc(c.industry) + '</dd></div>' +
      '<div><dt>交付成果</dt><dd>' + checks(c.deliverables) + '</dd></div>' +
      (c.evaluation ? '<div><dt>评估重点</dt><dd>' + esc(c.evaluation) + '</dd></div>' : '') +
      '</dl><a class="btn btn--solid" href="contact.html?service=implementation">咨询类似方案</a></div></aside>' +
      '</div>' +
      '<nav class="pager-links" aria-label="上一个 / 下一个案例">' + pager(prev, '上一个案例', 'is-prev') + pager(next, '下一个案例', 'is-next') + '</nav>' +
      '<p class="text-center mt-8"><a class="btn btn--outline" href="cases.html">查看全部案例</a></p>');
  }

  /* ---------- 新闻动态 ---------- */
  function renderNews() {
    var grid = slots('news')[0];
    if (!grid) {
      return;
    }
    var all = list('news').sort(byDateDesc);
    var filterBar = document.querySelector('[data-news-filter]');
    var pager = document.querySelector('[data-news-pager]');
    var categories = [];
    all.forEach(function (n) {
      if (n.category && categories.indexOf(n.category) === -1) {
        categories.push(n.category);
      }
    });
    var state = { category: param('category'), page: parseInt(param('page'), 10) || 1 };

    // 分类筛选（2 个及以上分类时显示）
    if (filterBar && categories.length > 1) {
      filterBar.hidden = false;
      filterBar.innerHTML = ['全部'].concat(categories).map(function (cat) {
        var value = cat === '全部' ? '' : cat;
        return '<button type="button" data-category="' + esc(value) + '">' + esc(cat) + '</button>';
      }).join('');
      filterBar.addEventListener('click', function (event) {
        var btn = event.target.closest ? event.target.closest('[data-category]') : null;
        if (!btn) {
          return;
        }
        state.category = btn.getAttribute('data-category');
        state.page = 1;
        draw(true);
      });
    }

    if (pager) {
      pager.addEventListener('click', function (event) {
        var btn = event.target.closest ? event.target.closest('[data-page]') : null;
        if (!btn || btn.disabled) {
          return;
        }
        state.page = parseInt(btn.getAttribute('data-page'), 10);
        draw(true);
      });
    }

    function draw(scroll) {
      var items = all.filter(function (n) { return !state.category || n.category === state.category; });
      var pages = Math.max(1, Math.ceil(items.length / NEWS_PAGE_SIZE));
      state.page = Math.min(Math.max(1, state.page), pages);
      var start = (state.page - 1) * NEWS_PAGE_SIZE;
      var visible = items.slice(start, start + NEWS_PAGE_SIZE);
      grid.innerHTML = visible.length ? visible.map(newsCard).join('') : '<p class="empty-note">暂无内容</p>';

      if (filterBar) {
        var buttons = filterBar.querySelectorAll('[data-category]');
        for (var i = 0; i < buttons.length; i++) {
          buttons[i].setAttribute('aria-pressed', buttons[i].getAttribute('data-category') === (state.category || '') ? 'true' : 'false');
        }
      }

      if (pager) {
        if (pages > 1) {
          var html = '<li><button type="button" data-page="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + '>上一页</button></li>';
          for (var p = 1; p <= pages; p++) {
            html += '<li><button type="button" data-page="' + p + '"' + (p === state.page ? ' aria-current="page"' : '') + ' aria-label="第 ' + p + ' 页">' + p + '</button></li>';
          }
          html += '<li><button type="button" data-page="' + (state.page + 1) + '"' + (state.page === pages ? ' disabled' : '') + '>下一页</button></li>';
          pager.innerHTML = html;
          pager.hidden = false;
        } else {
          pager.innerHTML = '';
          pager.hidden = true;
        }
      }

      var count = document.querySelector('[data-news-count]');
      if (count) {
        count.textContent = '共 ' + items.length + ' 条' + (pages > 1 ? '，第 ' + state.page + ' / ' + pages + ' 页' : '');
      }

      // 地址栏同步页码 / 分类，便于分享与返回
      if (window.history && window.history.replaceState) {
        var query = [];
        if (state.category) { query.push('category=' + encodeURIComponent(state.category)); }
        if (state.page > 1) { query.push('page=' + state.page); }
        var target = window.location.pathname + (query.length ? '?' + query.join('&') : '');
        if (target !== window.location.pathname + window.location.search) {
          try {
            window.history.replaceState(null, '', target);
          } catch (e) {
            // 本地双击打开（file://）时部分浏览器不允许改地址栏，忽略即可
          }
        }
      }
      if (scroll) {
        grid.scrollIntoView({ block: 'start' });
      }
    }
    draw(false);
  }

  function renderNewsDetail() {
    var all = list('news').sort(byDateDesc);
    var n = find(all, param('id'));
    if (!n) {
      notFound('没有找到这条新闻', 'news.html', '返回新闻动态');
      return;
    }
    var index = all.indexOf(n);
    var newer = all[index - 1];
    var older = all[index + 1];
    setMeta(n.title, n.summary, 'news-detail.html?id=' + encodeURIComponent(n.id));
    setText('[data-slot="title"]', n.title);
    setText('[data-slot="crumb"]', n.title);
    setText('[data-slot="subtitle"]', n.summary);
    var meta = document.querySelector('[data-slot="meta"]');
    if (meta) {
      meta.innerHTML = (n.category ? '<span class="tag">' + esc(n.category) + '</span>' : '') +
        '<time datetime="' + esc(n.date) + '">' + dateText(n.date) + '</time>';
    }

    var body = (n.body || []).map(function (block) {
      if (block.type === 'image') {
        return '<figure><img src="' + esc(block.src) + '" alt="' + esc(block.caption) + '" loading="lazy" decoding="async">' +
          (block.caption ? '<figcaption>' + esc(block.caption) + '</figcaption>' : '') + '</figure>';
      }
      return '<p>' + esc(block.text) + '</p>';
    }).join('');

    var gallery = (n.gallery || []).length
      ? '<h2 class="eyebrow mt-8">现场照片</h2><div class="gallery">' + n.gallery.map(function (src, i) {
        return '<img src="' + esc(src) + '" alt="现场照片 ' + (i + 1) + '" loading="lazy" decoding="async">';
      }).join('') + '</div>'
      : '';

    function pager(item, label, cls) {
      return item
        ? '<a class="' + cls + '" href="news-detail.html?id=' + encodeURIComponent(item.id) + '"><small>' + label + '</small>' + esc(item.title) + '</a>'
        : '<span></span>';
    }

    fill('detail',
      '<article class="article">' +
      '<figure><img src="' + esc(n.cover) + '" alt="' + esc(n.title) + '" width="1200" height="675"></figure>' +
      body + gallery +
      '<nav class="pager-links" aria-label="上一条 / 下一条">' + pager(newer, '上一条', 'is-prev') + pager(older, '下一条', 'is-next') + '</nav>' +
      '<p class="text-center mt-8"><a class="btn btn--outline" href="news.html">查看全部动态</a></p>' +
      '</article>');
  }

  /* ---------- 入口 ---------- */
  var routes = {
    home: renderHome,
    courses: renderCourses,
    course: renderCourseDetail,
    team: renderTeam,
    teacher: renderTeacherDetail,
    cases: renderCases,
    'case': renderCaseDetail,
    news: renderNews,
    'news-detail': renderNewsDetail
  };
  var page = document.body ? document.body.getAttribute('data-page') : '';
  if (routes[page]) {
    routes[page]();
  }
})();
