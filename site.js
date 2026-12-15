(function () {
  'use strict';
  const KEYWORDS = [
    'export', 'extern', 'func', 'let', 'mut', 'if', 'else', 'while', 'do', 'for', 'in',
    'return', 'type', 'enum', 'match', 'impl', 'class', 'interface', 'errors', 'raise',
    'rescue', 'after_err', 'after', 'macro', 'quote', 'unquote', 'use', 'static', 'as',
    'and', 'or', 'not', 'loop', 'break', 'continue', 'otherwise', 'self', 'const',
    'true', 'false', 'none', 'any', 'void'
  ].join('|');
  const TYPES = 'int|uint|u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64|bool|byte|str';
  const TOKEN = new RegExp(
    String.raw`(#[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])*')|\b(${KEYWORDS})\b|\b(${TYPES})\b|(\$[A-Za-z_]\w*)|\b(0x[0-9a-fA-F_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*)\b`,
    'gm'
  );
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function highlight(source) {
    if (window.SolidifyHighlight) return window.SolidifyHighlight.highlight(source);
    return esc(source).replace(TOKEN, (m, comment, str, chr, kw, ty, intr, num) => {
      if (comment) return '<span class="c">' + comment + '</span>';
      if (str || chr) return '<span class="s">' + (str || chr) + '</span>';
      if (kw) return '<span class="k">' + kw + '</span>';
      if (ty) return '<span class="t">' + ty + '</span>';
      if (intr) return '<span class="i">' + intr + '</span>';
      if (num) return '<span class="n">' + num + '</span>';
      return m;
    });
  }

  function host() {
    let out = '';
    let err = '';
    return {
      writeStdout: (t) => { out += t; },
      writeStderr: (t) => { err += t; },
      stdoutText: () => out,
      stderrText: () => err,
      read: () => -1,
      writeFd: () => -1,
      open: () => -1,
      close: () => {},
      baseDir: '',
      loadModule: async (path) => {
        const key = path.replace(/\.sld$/, '');
        const mods = (window.SolidifyStd || {}).modules || {};
        if (!(key in mods)) throw new Error('module ' + path + ' is not available here');
        return mods[key];
      }
    };
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(() => {
    document.querySelectorAll('code[data-lang="solidify"]').forEach((code) => {
      code.innerHTML = highlight(code.textContent);
    });

    document.querySelectorAll('pre').forEach((pre) => {
      if (pre.classList.contains('hl-pre') || pre.querySelector('.copy-btn')) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'copy-btn';
      button.textContent = 'COPY';
      button.setAttribute('aria-label', 'Copy code');
      button.addEventListener('click', async () => {
        const code = pre.querySelector('code');
        const text = (code ? code.innerText : pre.innerText).replace(/\n$/, '');
        let ok = true;
        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
          } else {
            const area = document.createElement('textarea');
            area.value = text;
            area.style.position = 'fixed';
            area.style.opacity = '0';
            document.body.appendChild(area);
            area.select();
            document.execCommand('copy');
            area.remove();
          }
        } catch (e) {
          ok = false;
        }
        button.textContent = ok ? 'COPIED' : 'FAILED';
        button.classList.toggle('done', ok);
        window.setTimeout(() => {
          button.textContent = 'COPY';
          button.classList.remove('done');
        }, 1400);
      });
      pre.appendChild(button);
    });

    const here = (location.pathname.split('/').pop() || 'index.html').replace(/\/$/, '') || 'index.html';
    document.querySelectorAll('.nav a').forEach((a) => {
      const target = (a.getAttribute('href') || '').split('/').pop();
      if (target === here || (here === '' && target === 'index.html')) a.classList.add('active');
    });

    const platformTabs = document.querySelectorAll('[data-platform]');
    const platformPanels = document.querySelectorAll('[data-panel]');
    platformTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        platformTabs.forEach((t) => t.classList.toggle('active', t === tab));
        platformPanels.forEach((p) => { p.hidden = p.getAttribute('data-panel') !== tab.getAttribute('data-platform'); });
      });
    });

    document.querySelectorAll('[data-run]').forEach((button) => {
      const name = button.getAttribute('data-run');
      const out = document.querySelector('[data-out="' + name + '"]');
      const programs = (window.SolidifyPrograms || []).find((p) => p.name === name);
      if (!out || !programs) return;
      button.addEventListener('click', async () => {
        if (button.disabled) return;
        button.disabled = true;
        button.textContent = 'Running…';
        out.textContent = 'running…';
        out.classList.remove('error');
        const h = host();
        try {
          const exit = await window.SolidifyPlayground.run(programs.code, h);
          const text = h.stdoutText() + (h.stderrText() ? '\n' + h.stderrText() : '');
          out.textContent = (text || '(no output)') + '\n→ exit ' + exit;
        } catch (e) {
          out.textContent = (h.stdoutText() || '') + (e && e.message ? e.message : String(e));
          out.classList.add('error');
        } finally {
          button.disabled = false;
          button.textContent = 'Run it';
        }
      });
    });
  });

  window.SolidifySite = { highlight, host, ready };
})();
