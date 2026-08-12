(function () {
  'use strict';

  const CONFIG_ID = '__fireant_ext_config__';

  function injectInterceptor() {
    if (window.__fireantInterceptorInjected) return;
    window.__fireantInterceptorInjected = true;

    const el = document.createElement('script');
    el.src = chrome.runtime.getURL('account-interceptor.js');
    el.onload = () => el.remove();
    el.onerror = () => el.remove();
    (document.head || document.documentElement || document).appendChild(el);
  }

  function injectConfig(configObj) {
    const json = JSON.stringify(configObj);
    let el = document.getElementById(CONFIG_ID);
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/json';
      el.id = CONFIG_ID;
      (document.head || document.documentElement || document).appendChild(el);
    }
    el.textContent = json;
    window.dispatchEvent(new CustomEvent('fireant-ext-config-ready'));
  }

  function fetchMembership() {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          { type: 'fireant-get-account' },
          (response) => {
            if (chrome.runtime.lastError) {
              resolve({ ok: false, reason: 'network', message: 'Không kết nối được background worker.' });
              return;
            }
            if (!response || !response.ok) {
              resolve({ ok: false, reason: 'network', message: 'Background worker lỗi.' });
              return;
            }
            resolve(response.payload);
          }
        );
      } catch (err) {
        resolve({ ok: false, reason: 'network', message: 'Không gửi được message tới background.' });
      }
    });
  }

  function showToast(message, type) {
    try {
      const host = document.createElement('div');
      host.id = '__fireant_ext_toast_' + Math.random().toString(36).slice(2);

      const toast = document.createElement('div');
      toast.textContent = 'WaterAnt: ' + message;
      toast.style.cssText = [
        'position:fixed',
        'right:16px',
        'bottom:16px',
        'max-width:320px',
        'padding:12px 16px',
        'border-radius:8px',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
        'font-size:13px',
        'line-height:1.4',
        'color:#fff',
        'background:#111827',
        'box-shadow:0 8px 24px rgba(0,0,0,0.28)',
        'z-index:2147483647',
        'cursor:pointer',
        'opacity:0',
        'transform:translateY(8px)',
        'transition:opacity 0.25s,transform 0.25s',
      ].join(';');

      const bg = type === 'error' ? '#dc2626' : (type === 'warn' ? '#b45309' : '#111827');
      toast.style.background = bg;

      host.appendChild(toast);
      (document.body || document.documentElement).appendChild(host);

      requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
      });

      const hide = () => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => {
          if (host.parentNode) host.parentNode.removeChild(host);
        }, 300);
      };
      toast.addEventListener('click', hide);
      setTimeout(hide, 6000);
    } catch (err) {}
  }

  async function main() {
    injectInterceptor();

    injectConfig({ status: 'pending' });

    const result = await fetchMembership();

    if (result && result.ok) {
      injectConfig({ status: 'ok', membership: result.membership });
      return;
    }

    injectConfig({ status: 'nologin', reason: result ? result.reason : 'unknown' });

    if (result && result.reason === 'elsewhere') {
      showToast(result.message, 'warn');
    } else if (result && result.reason === 'invalid') {
      showToast(result.message, 'warn');
    } else if (result && result.reason === 'network') {
      showToast(result.message, 'error');
    }
  }

  if (document.documentElement) {
    main().catch((err) => {
      injectConfig({ status: 'nologin', reason: 'content-error' });
    });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      main().catch((err) => {
        injectConfig({ status: 'nologin', reason: 'content-error' });
      });
    }, { once: true });
  }
})();