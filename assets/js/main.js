/* ==========================================================================
   北深朗润官网 - 交互脚本
   零依赖原生 JS。用于移动端汉堡菜单切换、咨询表单（mailto）与轻量滚动渐显。
   列表 / 详情的数据渲染见 assets/js/render.js。
   ========================================================================== */
(function () {
  'use strict';

  /**
   * 移动端导航汉堡菜单：
   * - 切换 .main-nav 的显示；
   * - 维护按钮的 aria-expanded（可访问性，屏幕阅读器读取展开状态）；
   * - 维护 aria-controls 指向被控制导航（HTML 中已静态写好）。
   */
  function initNavToggle() {
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.querySelector('.main-nav');
    if (!toggle || !nav) {
      return;
    }

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    toggle.addEventListener('click', function () {
      var current = toggle.getAttribute('aria-expanded') === 'true';
      setOpen(!current);
    });

    // 点击导航链接后，在移动端自动收起菜单
    nav.addEventListener('click', function (event) {
      if (event.target.tagName === 'A') {
        setOpen(false);
      }
    });

    // 键盘 Esc 收起菜单（可访问性）
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        toggle.focus();
      }
    });

    // 视口变宽时，若菜单处于折叠态则确保桌面样式正常（由 CSS 媒体查询接管显示）
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1024) {
        setOpen(false);
      }
    });
  }

  /**
   * 咨询表单（纯静态站点，无后端）：
   * - 地址栏 ?service=training / agents / implementation / partnership 时预选「意向服务」；
   * - 提交时校验必填项，然后用 mailto: 打开访客本机的邮件客户端，把填写内容带入邮件正文，
   *   由访客确认后发送到公司邮箱。页面本身不保存、不上传任何信息。
   * - 以后接入后端接口时，只需替换 submit 处理逻辑。
   */
  function initContactForm() {
    var form = document.querySelector('[data-contact-form]');
    if (!form) {
      return;
    }
    var status = form.querySelector('[data-form-status]');
    var select = form.querySelector('select[name="service"]');
    var match = /[?&]service=([a-z]+)/.exec(window.location.search);
    if (select && match) {
      for (var i = 0; i < select.options.length; i++) {
        if (select.options[i].value === match[1]) {
          select.selectedIndex = i;
        }
      }
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
        return;
      }
      if (form.website && form.website.value) {
        return; // 机器人陷阱字段
      }
      function val(name) {
        var el = form.elements[name];
        return el ? String(el.value || '').trim() : '';
      }
      var service = select && select.selectedIndex > 0 ? select.options[select.selectedIndex].text : '';
      var lines = [
        '姓名：' + val('name'),
        '公司名称：' + val('company'),
        '联系方式：' + val('contact'),
        '意向服务：' + service,
        '希望解决的业务问题：' + (val('message') || '（未填写）'),
        '',
        '（来自北深朗润官网咨询表单）'
      ];
      var to = form.getAttribute('data-mailto') || 'lianluoxia@iertc.cn';
      var href = 'mailto:' + to +
        '?subject=' + encodeURIComponent('官网咨询：' + service + ' - ' + val('company')) +
        '&body=' + encodeURIComponent(lines.join('\n'));
      window.location.href = href;
      if (status) {
        status.hidden = false;
      }
    });
  }

  /**
   * 滚动渐显（轻量）：
   * - 仅当浏览器支持 IntersectionObserver 且用户未开启「减少动画」时启用；
   * - 先给 <html> 加 .reveal-ready 再隐藏元素，因此 JS 失败 / 不支持时内容始终可见；
   * - 目标元素由选择器自动标记 data-reveal，无需逐页改 HTML。
   */
  function initReveal() {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      return;
    }

    var targets = document.querySelectorAll(
      '.section__title, .section__lead, .card:not([data-extra]), .steps > li, .facts > div, .news-item, .form, .error-page .container'
    );
    if (!targets.length) {
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -40px 0px', threshold: 0 });

    var pending = Array.prototype.slice.call(targets);
    pending.forEach(function (el) {
      el.setAttribute('data-reveal', '');
      observer.observe(el);
    });
    document.documentElement.classList.add('reveal-ready');

    // 兜底：快速滚动 / 锚点跳转时元素可能「跳过」视口而收不到回调，
    // 滚动时把所有已进入或已越过视口的元素直接显示，保证内容不会一直隐藏。
    var ticking = false;
    function sweep() {
      ticking = false;
      var limit = window.innerHeight;
      pending = pending.filter(function (el) {
        if (el.classList.contains('is-visible')) {
          return false;
        }
        if (el.getBoundingClientRect().top < limit) {
          el.classList.add('is-visible');
          observer.unobserve(el);
          return false;
        }
        return true;
      });
      if (!pending.length) {
        window.removeEventListener('scroll', onScroll);
      }
    }
    function onScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(sweep);
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    sweep();

    // 兜底 1：打印前把所有渐显目标强制显示（双保险，配合 @media print）。
    // 防止打印 / 另存为 PDF 时首屏以下内容仍为 opacity:0 而打印出空白区块。
    function showAllForPrint() {
      pending.forEach(function (el) {
        el.classList.add('is-visible');
      });
      pending = [];
    }
    window.addEventListener('beforeprint', showAllForPrint);

    // 兜底 2：页内锚点跳转时，IntersectionObserver 回调可能未及时触发，
    // 导致目标区域（含其后所有已越过视口的元素）仍透明。在 hashchange
    // 与初次带 hash 加载时主动 sweep 一次；仍不可见的目标直接显示。
    function revealAnchorTarget() {
      if (!location.hash) {
        return;
      }
      var target = document.querySelector(location.hash);
      if (!target) {
        return;
      }
      // 目标本身及其后所有渐显元素立即显示
      pending = pending.filter(function (el) {
        var afterTarget = target.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
        if (el === target || afterTarget) {
          el.classList.add('is-visible');
          observer.unobserve(el);
          return false;
        }
        return true;
      });
    }
    window.addEventListener('hashchange', revealAnchorTarget);
    // 页面初次带 hash 加载时，DOM 就绪后兜底一次
    revealAnchorTarget();
  }

  // DOM 就绪后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initNavToggle();
      initContactForm();
      initReveal();
    });
  } else {
    initNavToggle();
    initContactForm();
    initReveal();
  }
})();
