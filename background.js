const API_BASE = 'https://water-ant.vercel.app';
const TOKEN_KEY = 'token';

const TOKEN_INVALID = 'Token không hợp lệ hoặc đã hết hạn.';
const TOKEN_ELSEWHERE = 'Tài khoản đã được đăng nhập tại nơi khác, vui lòng đăng nhập lại.';

function getToken() {
  return new Promise((resolve) => {
    chrome.storage.local.get(TOKEN_KEY, (res) => resolve(res[TOKEN_KEY] || null));
  });
}

function clearToken() {
  return new Promise((resolve) => {
    chrome.storage.local.remove(TOKEN_KEY, () => resolve());
  });
}

async function getAccount() {
  const token = await getToken();
  if (!token) {
    return { ok: false, reason: 'nologin', message: 'Chưa đăng nhập.' };
  }

  let res;
  try {
    res = await fetch(API_BASE + '/api/user/account', {
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
    });
  } catch (err) {
    return { ok: false, reason: 'network', message: 'Không kết nối được máy chủ đăng nhập.' };
  }

  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    return { ok: false, reason: 'network', message: 'Phản hồi máy chủ không hợp lệ.' };
  }

  if (data && typeof data.error === 'string') {
    if (data.error === TOKEN_INVALID) {
      await clearToken();
      return { ok: false, reason: 'invalid', message: TOKEN_INVALID };
    }
    if (data.error === TOKEN_ELSEWHERE) {
      await clearToken();
      return { ok: false, reason: 'elsewhere', message: TOKEN_ELSEWHERE };
    }
    await clearToken();
    return { ok: false, reason: 'invalid', message: data.error };
  }
  if (!res.ok) {
    await clearToken();
    return { ok: false, reason: 'invalid', message: 'HTTP ' + res.status };
  }
  return { ok: true, membership: data };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'fireant-get-account') {
    getAccount()
      .then((result) => sendResponse({ ok: true, payload: result }))
      .catch((err) => sendResponse({ ok: false, error: String(err && err.message || err) }));
    return true;
  }

  return false;
});