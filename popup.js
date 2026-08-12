(function () {
  'use strict';

  const API_BASE = 'https://water-ant.vercel.app';
  const TOKEN_KEY = 'token';

  const TOKEN_INVALID = 'Token không hợp lệ hoặc đã hết hạn.';
  const TOKEN_ELSEWHERE = 'Tài khoản đã được đăng nhập tại nơi khác, vui lòng đăng nhập lại.';

  const $ = (id) => document.getElementById(id);
  const loadingSection = $('loading-section');
  const loginSection = $('login-section');
  const userSection = $('user-section');
  const loginForm = $('login-form');
  const phoneInput = $('phone');
  const passwordInput = $('password');
  const loginBtn = $('login-btn');
  const loginError = $('login-error');
  const userPhone = $('user-phone');
  const userExpired = $('user-expired');
  const userLevel = $('user-level');
  const logoutBtn = $('logout-btn');
  const statusDot = $('status-dot');
  const statusText = $('status-text');

  function getToken() {
    return new Promise((resolve) => {
      chrome.storage.local.get(TOKEN_KEY, (res) => resolve(res[TOKEN_KEY] || null));
    });
  }

  function setToken(token) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [TOKEN_KEY]: token }, () => resolve());
    });
  }

  function clearToken() {
    return new Promise((resolve) => {
      chrome.storage.local.remove(TOKEN_KEY, () => resolve());
    });
  }

  async function api(path, { method = 'GET', body, token } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;

    let res;
    try {
      res = await fetch(API_BASE + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new Error('network');
    }

    let data = null;
    try {
      data = await res.json();
    } catch (err) {}

    if (data && typeof data.error === 'string') {
      throw new Error(data.error);
    }
    if (!res.ok) {
      throw new Error('HTTP ' + res.status);
    }
    return data;
  }

  function show(section) {
    loadingSection.classList.add('hidden');
    loginSection.classList.add('hidden');
    userSection.classList.add('hidden');
    section.classList.remove('hidden');
  }

  function setStatus(on, text) {
    statusDot.classList.toggle('dot-on', on);
    statusDot.classList.toggle('dot-off', !on);
    statusText.textContent = text;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch (err) {
      return iso;
    }
  }

  function levelLabel(level) {
    if (level == null) return '—';
    const map = { 0: 'Free', 1: 'Basic', 2: 'Pro', 3: 'Premium' };
    return map[level] != null ? map[level] : 'Không xác định';
  }

  function showLoginError(msg) {
    loginError.textContent = msg;
  }

  async function openPopup() {
    show(loadingSection);
    setStatus(false, 'Đang kiểm tra…');

    const token = await getToken();
    if (!token) {
      show(loginSection);
      setStatus(false, 'Chưa đăng nhập');
      return;
    }

    try {
      const me = await api('/api/user/me', { token });
      userPhone.textContent = me.phone || '—';
      userExpired.textContent = formatDate(me.expiredDate);

      try {
        const acc = await api('/api/user/account', { token });
        userLevel.textContent = levelLabel(acc.level);
      } catch (err) {
        userLevel.textContent = '—';
      }

      show(userSection);
      setStatus(true, 'Đã đăng nhập');
    } catch (err) {
      const msg = err && err.message ? err.message : 'network';
      if (msg === TOKEN_INVALID || msg === TOKEN_ELSEWHERE) {
        await clearToken();
        show(loginSection);
        setStatus(false, 'Phiên hết hạn');
        showLoginError(msg === TOKEN_ELSEWHERE ? TOKEN_ELSEWHERE : 'Phiên đã hết hạn, vui lòng đăng nhập lại.');
      } else if (msg === 'network') {
        show(loginSection);
        setStatus(false, 'Không kết nối được máy chủ');
        showLoginError('Không kết nối được máy chủ đăng nhập. Thử lại.');
      } else {
        await clearToken();
        show(loginSection);
        setStatus(false, 'Phiên lỗi');
        showLoginError('Phiên không hợp lệ, vui lòng đăng nhập lại.');
      }
    }
  }

  async function onLoginSubmit(e) {
    e.preventDefault();
    loginBtn.disabled = true;
    showLoginError('');

    const phone = phoneInput.value.trim();
    const password = passwordInput.value;

    if (!phone || !password) {
      showLoginError('Vui lòng nhập đủ số điện thoại và mật khẩu.');
      loginBtn.disabled = false;
      return;
    }

    try {
      const data = await api('/api/user/login', {
        method: 'POST',
        body: { phone, password },
      });
      if (!data || !data.token) {
        throw new Error('Phản hồi đăng nhập không hợp lệ.');
      }
      await setToken(data.token);

      userPhone.textContent = (data.user && data.user.phone) || phone;
      userExpired.textContent = formatDate(data.user && data.user.expiredDate);

      try {
        const acc = await api('/api/user/account', { token: data.token });
        userLevel.textContent = levelLabel(acc.level);
      } catch (err) {
        userLevel.textContent = '—';
      }

      passwordInput.value = '';
      show(userSection);
      setStatus(true, 'Đã đăng nhập');
    } catch (err) {
      const msg = err && err.message ? err.message : 'network';
      if (msg === 'network') {
        showLoginError('Không kết nối được máy chủ đăng nhập.');
      } else {
        showLoginError(msg);
      }
    } finally {
      loginBtn.disabled = false;
    }
  }

  async function onLogout() {
    logoutBtn.disabled = true;
    await clearToken();
    show(loginSection);
    setStatus(false, 'Chưa đăng nhập');
    showLoginError('');
    logoutBtn.disabled = false;
  }

  loginForm.addEventListener('submit', onLoginSubmit);
  logoutBtn.addEventListener('click', onLogout);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (!changes[TOKEN_KEY]) return;
    if (changes[TOKEN_KEY].newValue === undefined) {
      if (!userSection.classList.contains('hidden')) {
        show(loginSection);
        setStatus(false, 'Phiên hết hạn');
        showLoginError(TOKEN_ELSEWHERE);
      }
    }
  });

  document.addEventListener('DOMContentLoaded', openPopup);
})();