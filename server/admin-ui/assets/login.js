'use strict';
(function () {
  const form = document.getElementById('login-form');
  const err = document.getElementById('login-error');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    err.textContent = '';
    const username = form.username.value.trim();
    const password = form.password.value;
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-BSLR-Admin': '1' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password })
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        window.location.href = '/admin/';
        return;
      }
      err.textContent = (body.error && body.error.message) || '登录失败，请重试';
      err.hidden = false;
    } catch {
      err.textContent = '网络错误，请稍后再试';
      err.hidden = false;
    }
  });
})();
