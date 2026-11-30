/* ==========================================================================
   北深朗润官网 - 交互脚本
   零依赖原生 JS。用于移动端汉堡菜单切换、联系表单占位与轻量滚动渐显。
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
      if (window.innerWidth >= 768) {
        setOpen(false);
      }
    });
  }

  /**
   * 联系表单：前端静态占位，不实际提交。
   * 阻止默认提交并提示「待填写」接口信息。
   */
  function initContactForm() {
    var form = document.querySelector('[data-static-form]');
    if (!form) {
      return;
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var notice = form.querySelector('.form__notice');
      if (notice) {
        notice.hidden = false;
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
      '.section__title, .section__lead, .card, .news-item, .placeholder-block, .form, .error-page .container'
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
