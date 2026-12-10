/* Silent WAF guard: scans page URL, fetch, XHR, and form posts. No UI. */
(() => {
'use strict';

const stats = { scanned: 0, blocked: 0, flagged: 0 };
window.__wafStats = stats;

let waf = null;

function inspect(url, body) {
  if (!waf) return null;
  try {
    const r = waf.check({ method: 'GET', url: url || '', headers: '', body: body || '' });
    stats.scanned++;
    if (r.verdict === 'block') stats.blocked++;
    else if (r.verdict === 'flag') stats.flagged++;
    return r;
  } catch (_) {
    return null;
  }
}

function blockedResponse() {
  return new Response('Blocked by WAF', { status: 403, statusText: 'Forbidden' });
}

const origFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  try {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    let body = '';
    if (init && typeof init.body === 'string') body = init.body;
    else if (input && typeof input === 'object' && input.clone) {
      try { body = await input.clone().text(); } catch (_) { /* ignore */ }
    }
    const r = inspect(url, body);
    if (r && r.verdict === 'block') return blockedResponse();
  } catch (_) { /* fail open */ }
  return origFetch(input, init);
};

const origOpen = XMLHttpRequest.prototype.open;
const origSend = XMLHttpRequest.prototype.send;
XMLHttpRequest.prototype.open = function (method, url) {
  this.__wafUrl = url;
  return origOpen.apply(this, arguments);
};
XMLHttpRequest.prototype.send = function (body) {
  try {
    const r = inspect(this.__wafUrl || '', typeof body === 'string' ? body : '');
    if (r && r.verdict === 'block') {
      try { this.abort(); } catch (_) { /* ignore */ }
      return;
    }
  } catch (_) { /* fail open */ }
  return origSend.apply(this, arguments);
};

document.addEventListener('submit', (e) => {
  try {
    const f = e.target;
    const vals = Array.from((f && f.elements) || []).map((el) => el.value || '').join(' ');
    const r = inspect((f && f.action) || location.href, vals);
    if (r && r.verdict === 'block') e.preventDefault();
  } catch (_) { /* fail open */ }
}, true);

async function load() {
  try {
    const res = await fetch('waf.wasm');
    if (!res.ok) return;
    waf = await window.SolidifyWaf.loadWaf(new Uint8Array(await res.arrayBuffer()));
    inspect(location.href, '');
  } catch (_) { /* fail open */ }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load);
else load();
})();
