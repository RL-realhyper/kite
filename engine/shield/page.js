(tasks) => {
  const native = { define: Object.defineProperty, describe: Object.getOwnPropertyDescriptor, apply: Reflect.apply };
  const wrap = (owner, name, handler) => {
    const original = owner?.[name];
    if (typeof original !== 'function') return;
    const wrapped = new Proxy(original, { apply: (target, self, args) => handler(target, self, args) });
    const current = native.describe(owner, name);
    if (current && !current.configurable && !current.writable) return;
    native.define(owner, name, { ...(current ?? { configurable: true, enumerable: true, writable: true }), value: wrapped });
  };

  const strip = (value, keys, depth = 4) => {
    if (!value || typeof value !== 'object' || depth < 0) return value;
    if (Array.isArray(value)) {
      if (value.length <= 64) for (const item of value) strip(item, keys, depth - 1);
      return value;
    }
    for (const key of keys) if (key in value) delete value[key];
    for (const key of ['playerResponse', 'response', 'contents', 'unserializedPrefetchData', 'watchEndpoint', 'endpoint', 'playerConfig']) {
      if (value[key] && typeof value[key] === 'object') strip(value[key], keys, depth - 1);
    }
    return value;
  };

  const dropEntries = (value, lists, isAd, depth = 5) => {
    if (!value || typeof value !== 'object' || depth < 0) return;
    for (const key of Object.keys(value)) {
      const child = value[key];
      if (Array.isArray(child) && lists.includes(key)) {
        for (let i = child.length - 1; i >= 0; i--) if (isAd(child[i])) child.splice(i, 1);
      }
    }
  };

  const at = (value, path) => path.split('.').reduce((item, key) => item?.[key], value);

  const actions = {
    request({ paths, key, value }) {
      wrap(JSON, 'stringify', (target, self, args) => {
        const body = args[0];
        if (body && typeof body === 'object') {
          for (const path of paths) {
            const owner = at(body, path);
            if (owner && typeof owner === 'object') owner[key] = value;
          }
        }
        return native.apply(target, self, args);
      });
    },
    skipWait({ player, longest = 1000, small = 1000 }) {
      const waitIn = (bytes) => {
        for (let i = 0; i < bytes.length - 2; i++) {
          if (bytes[i] !== 0x20) continue;
          let value = 0;
          for (let n = 0; n < 4 && i + 1 + n < bytes.length; n++) {
            const byte = bytes[i + 1 + n];
            value |= (byte & 127) << (7 * n);
            if (byte < 128) break;
          }
          if (value > longest && value < 120000) return value;
        }
        return 0;
      };
      const readSmall = async (body) => {
        const reader = body.getReader();
        const bytes = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) return bytes;
          if (bytes.length + value.length > small) { reader.cancel().catch(() => 0); return null; }
          bytes.push(...value);
        }
      };
      const restarts = new Map();
      const restart = () => {
        const element = document.querySelector(player);
        const id = element?.getVideoData?.()?.video_id;
        const video = element?.querySelector('video');
        if (!id || (restarts.get(id) ?? 0) > 1 || typeof element.loadVideoById !== 'function' || (video && video.currentTime > 1)) return;
        restarts.set(id, (restarts.get(id) ?? 0) + 1);
        const from = Number(new URLSearchParams(location.search).get('t')?.replace('s', '')) || 0;
        element.cancelPlayback?.();
        element.loadVideoById(id, from);
      };
      wrap(window, 'fetch', (target, self, args) => {
        const reply = native.apply(target, self, args);
        const url = String(args[0]?.url ?? args[0]);
        if (!url.includes('.googlevideo.com/') || !url.includes('sabr=1')) return reply;
        return reply.then((response) => {
          if (response.ok && response.body) {
            readSmall(response.clone().body).then((bytes) => { if (bytes && waitIn(bytes)) restart(); }).catch(() => 0);
          }
          return response;
        });
      });
    },
    hideText({ rules }) {
      const tests = rules.map(([selector, text]) => {
        const pattern = /^\/(.+)\/([a-z]*)$/.exec(text);
        const expression = pattern ? new RegExp(pattern[1], pattern[2]) : null;
        return [selector, expression ? (content) => expression.test(content) : (content) => content.includes(text)];
      });
      let waiting = false;
      const look = () => {
        waiting = false;
        for (const [selector, matches] of tests) {
          for (const element of document.querySelectorAll(selector)) {
            if (matches(element.textContent)) element.style.setProperty('display', 'none', 'important');
          }
        }
      };
      const later = () => { if (!waiting) { waiting = true; setTimeout(look, 120); } };
      const start = () => { look(); new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true }); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
      else start();
    },
    prune({ keys, globals = [], entries = [] }) {
      const clean = (value) => {
        try {
          strip(value, keys);
          for (const { lists, path } of entries) {
            dropEntries(value, lists, (item) => Boolean(at(item, path)));
            dropEntries(value?.reelWatchSequenceResponse, lists, (item) => Boolean(at(item, path)));
          }
        } catch { return value; }
        return value;
      };
      wrap(JSON, 'parse', (target, self, args) => clean(native.apply(target, self, args)));
      wrap(Response.prototype, 'json', (target, self, args) => native.apply(target, self, args).then(clean));
      const response = native.describe(XMLHttpRequest.prototype, 'response');
      if (response?.get) {
        native.define(XMLHttpRequest.prototype, 'response', { ...response, get() {
          const value = native.apply(response.get, this, []);
          return this.responseType === 'json' ? clean(value) : value;
        } });
      }
      for (const name of globals) {
        let stored = clean(window[name]);
        native.define(window, name, { configurable: true, enumerable: true, get: () => stored, set: (value) => { stored = clean(value); } });
      }
    },
  };

  for (const [name, options] of tasks) {
    try { actions[name]?.(options); } catch { continue; }
  }
}
