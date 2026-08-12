(function () {
  'use strict';

  const CONFIG_ID = '__fireant_ext_config__';

  function readConfig() {
    try {
      const el = document.getElementById(CONFIG_ID);
      if (!el) return null;
      const text = el.textContent;
      if (!text) return null;
      return JSON.parse(text);
    } catch (err) {
      return null;
    }
  }

  function isTerminal(cfg) {
    return cfg && cfg.status !== 'pending';
  }

  let _cached = null;
  let _cacheTs = 0;
  let _pending = null;

  function waitForConfig() {
    if (_cached && Date.now() - _cacheTs < 1000) {
      return Promise.resolve(_cached);
    }
    if (_pending) return _pending;

    const cur = readConfig();
    if (isTerminal(cur)) {
      _cached = cur;
      _cacheTs = Date.now();
      return Promise.resolve(cur);
    }

    _pending = new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        const cfg = readConfig();
        _cached = cfg;
        _cacheTs = Date.now();
        _pending = null;
        resolve(cfg);
      };

      const onReady = () => {
        const cfg = readConfig();
        if (isTerminal(cfg)) finish();
      };
      window.addEventListener('fireant-ext-config-ready', onReady);

      const start = Date.now();
      const interval = setInterval(() => {
        const cfg = readConfig();
        if (isTerminal(cfg)) {
          clearInterval(interval);
          window.removeEventListener('fireant-ext-config-ready', onReady);
          finish();
        }
      }, 50);

      setTimeout(() => {
        if (done) return;
        clearInterval(interval);
        window.removeEventListener('fireant-ext-config-ready', onReady);
        resolve(null);
      }, 60000);
    });

    return _pending;
  }

  function getMembership(cfg) {
    if (cfg && cfg.status === 'ok' && cfg.membership) {
      return cfg.membership;
    }
    return null;
  }

  function matches(url) {
    try {
      const u = new URL(String(url), window.location.href);
      return /^\/me\/account(\/.*)?$/.test(u.pathname);
    } catch (err) {
      return false;
    }
  }

  function patchMembership(data, membership) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
    if (!membership) return false;
    data.membership = JSON.parse(JSON.stringify(membership));
    return true;
  }

  const origFetch = window.fetch;

  if (typeof origFetch === 'function') {
    window.fetch = async function (input, init) {
      let url = null;
      if (typeof input === 'string') {
        url = input;
      } else if (input && typeof input.url === 'string') {
        url = input.url;
      }

      if (url !== null && matches(url)) {
        const cfg = await waitForConfig();
        const membership = getMembership(cfg);
        if (!membership) {
          return origFetch.apply(this, arguments);
        }
        try {
          const real = await origFetch.apply(this, arguments);
          const text = await real.clone().text();
          const data = JSON.parse(text);
          if (patchMembership(data, membership)) {
            return new Response(JSON.stringify(data), {
              status: real.status,
              statusText: real.statusText,
              headers: real.headers,
            });
          }
          return real;
        } catch (err) {
          throw err;
        }
      }

      return origFetch.apply(this, arguments);
    };
  }

  const proto = XMLHttpRequest.prototype;
  const origOpen = proto.open;
  const origSend = proto.send;
  const origSetRequestHeader = proto.setRequestHeader;
  const origGetResponseHeader = proto.getResponseHeader;

  proto.open = function (method, url) {
    this.__fireantTarget = matches(String(url || ''));
    this.__fireantMethod = String(method || 'GET').toUpperCase();
    this.__fireantURL = String(url || '');
    this.__fireantHeaders = new Headers();
    this.__fireantDone = false;
    this.__fireantRealHeaders = null;
    return origOpen.apply(this, arguments);
  };

  proto.setRequestHeader = function (name, value) {
    if (this.__fireantTarget && this.__fireantHeaders) {
      try { this.__fireantHeaders.append(name, value); } catch (err) {}
    }
    return origSetRequestHeader.apply(this, arguments);
  };

  proto.send = function () {
    const xhr = this;
    if (xhr.__fireantTarget && !xhr.__fireantDone) {
      xhr.__fireantDone = true;

      const init = {
        method: xhr.__fireantMethod,
        headers: xhr.__fireantHeaders,
        credentials: xhr.withCredentials ? 'include' : 'same-origin',
      };

      origFetch(xhr.__fireantURL, init)
        .then(async (res) => {
          const text = await res.clone().text();
          let outText = text;
          try {
            const cfg = await waitForConfig();
            const membership = getMembership(cfg);
            if (membership) {
              const data = JSON.parse(text);
              if (patchMembership(data, membership)) outText = JSON.stringify(data);
            }
          } catch (err) {}
          xhr.__fireantRealHeaders = res.headers;

          const responseType = xhr.responseType;
          try {
            Object.defineProperty(xhr, 'readyState', {
              configurable: true, get() { return 4; },
            });
            Object.defineProperty(xhr, 'status', {
              configurable: true, get() { return res.status; },
            });
            Object.defineProperty(xhr, 'statusText', {
              configurable: true, get() { return res.statusText || 'OK'; },
            });
            Object.defineProperty(xhr, 'responseText', {
              configurable: true, get() { return responseType === 'json' ? '' : outText; },
            });
            Object.defineProperty(xhr, 'response', {
              configurable: true, get() { return responseType === 'json' ? JSON.parse(outText) : outText; },
            });
          } catch (err) {}

          queueMicrotask(() => {
            try {
              xhr.dispatchEvent(new Event('readystatechange'));
              xhr.dispatchEvent(new Event('load'));
              xhr.dispatchEvent(new Event('loadend'));
            } catch (err) {}
          });
        })
        .catch((err) => {
          queueMicrotask(() => {
            try {
              Object.defineProperty(xhr, 'status', { configurable: true, get() { return 0; } });
              xhr.dispatchEvent(new Event('error'));
              xhr.dispatchEvent(new Event('loadend'));
            } catch (e) {}
          });
        });
      return;
    }

    return origSend.apply(this, arguments);
  };

  proto.getResponseHeader = function (name) {
    if (this.__fireantTarget && this.__fireantRealHeaders) {
      const v = this.__fireantRealHeaders.get(name);
      return v === null ? null : v;
    }
    return origGetResponseHeader.apply(this, arguments);
  };
})();