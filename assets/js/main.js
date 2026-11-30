/* ==========================================================================
   北深朗润官网 - 交互脚本
   零依赖原生 JS。仅用于移动端汉堡菜单切换等基础交互。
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

  // DOM 就绪后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initNavToggle();
      initContactForm();
    });
  } else {
    initNavToggle();
    initContactForm();
  }
})();
