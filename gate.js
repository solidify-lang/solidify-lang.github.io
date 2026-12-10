/* Proof-of-work gate: mine a nonce at difficulty 2 (00 hex prefix). */
(() => {
'use strict';

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

function sha256hex(input) {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const total = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(total);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(total - 4, bitLen >>> 0);
  view.setUint32(total - 8, Math.floor(bitLen / 4294967296));

  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
             0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array(64);

  for (let block = 0; block < total; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

const api = { sha256hex };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.SolidifyPowGate = api;

if (typeof document === 'undefined') return;

const BASE = 'solidify-lang.github.io:pow-gate:v1:';
const DIFF_PREFIX = '00';

function init() {
  const btn = document.getElementById('gate-mine');
  if (!btn) return;
  const resetBtn = document.getElementById('gate-reset');
  const triesEl = document.getElementById('gate-tries');
  const rateEl = document.getElementById('gate-rate');
  const hashEl = document.getElementById('gate-hash');
  const barEl = document.getElementById('gate-bar');
  const secret = document.getElementById('gate-secret');
  const statusEl = document.getElementById('gate-status');

  let mining = false;
  let nonce = 0;
  let tries = 0;
  let started = 0;

  function stats() {
    const dt = (Date.now() - started) / 1000;
    triesEl.textContent = tries.toLocaleString();
    rateEl.textContent = dt > 0 ? Math.round(tries / dt).toLocaleString() + ' h/s' : '0 h/s';
    barEl.style.width = Math.min(100, (tries / 1024) * 100) + '%';
  }

  function unlock(foundNonce, hash) {
    mining = false;
    triesEl.textContent = tries.toLocaleString();
    btn.disabled = false;
    btn.textContent = 'Mine again';
    resetBtn.hidden = false;
    secret.hidden = false;
    document.getElementById('gate-nonce').textContent = foundNonce;
    document.getElementById('gate-foundhash').textContent = hash;
    document.getElementById('gate-secret-tries').textContent = tries.toLocaleString();
    statusEl.textContent = 'gate open';
    statusEl.className = 'gate-status ok';
    try {
      localStorage.setItem('solidify-pow-gate', JSON.stringify({ nonce: foundNonce, hash }));
    } catch (_) { /* private mode */ }
  }

  function chunk() {
    if (!mining) return;
    const end = Date.now() + 24;
    while (Date.now() < end) {
      const hash = sha256hex(BASE + nonce);
      tries++;
      if (tries % 64 === 0) hashEl.textContent = hash;
      if (hash.startsWith(DIFF_PREFIX)) {
        hashEl.textContent = hash;
        stats();
        unlock(nonce, hash);
        return;
      }
      nonce++;
    }
    stats();
    setTimeout(chunk, 0);
  }

  btn.addEventListener('click', () => {
    mining = true;
    nonce = 0;
    tries = 0;
    started = Date.now();
    btn.disabled = true;
    btn.textContent = 'Mining…';
    resetBtn.hidden = true;
    secret.hidden = true;
    statusEl.textContent = 'mining at difficulty 2 (00…)';
    statusEl.className = 'gate-status running';
    chunk();
  });

  resetBtn.addEventListener('click', () => {
    try { localStorage.removeItem('solidify-pow-gate'); } catch (_) { /* ignore */ }
    secret.hidden = true;
    resetBtn.hidden = true;
    btn.textContent = 'Mine';
    statusEl.textContent = 'ready';
    statusEl.className = 'gate-status';
    triesEl.textContent = '0';
    rateEl.textContent = '0 h/s';
    hashEl.textContent = '—';
    barEl.style.width = '0%';
  });

  try {
    const saved = JSON.parse(localStorage.getItem('solidify-pow-gate') || 'null');
    if (saved && typeof saved.nonce === 'number' && typeof saved.hash === 'string') {
      if (sha256hex(BASE + saved.nonce) === saved.hash && saved.hash.startsWith(DIFF_PREFIX)) {
        tries = saved.nonce + 1;
        nonce = saved.nonce;
        hashEl.textContent = saved.hash;
        unlock(saved.nonce, saved.hash);
      }
    }
  } catch (_) { /* ignore */ }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
