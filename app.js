/* Solidify site: accessible tabs, hash routing, tiny Solidify highlighter, copy buttons. */
(() => {
  'use strict';

  const BASE_TITLE = 'Solidify — a systems language';
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
  const names = tabs.map(tab => tab.dataset.tab);
  const labels = Object.fromEntries(tabs.map(tab => [tab.dataset.tab, tab.textContent.trim()]));

  function setHash(name) {
    try {
      history.replaceState(null, '', '#' + name);
    } catch (_) {
      location.hash = name;
    }
  }

  function activate(name, options = {}) {
    const { focus = false, scroll = true } = options;
    if (!names.includes(name)) name = 'overview';

    tabs.forEach(tab => {
      const selected = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });

    panels.forEach(panel => {
      const selected = panel.id === 'panel-' + name;
      panel.hidden = !selected;
      if (selected) {
        panel.classList.remove('is-entering');
        void panel.offsetWidth;
        panel.classList.add('is-entering');
      }
    });

    document.title = name === 'overview' ? BASE_TITLE : `Solidify — ${labels[name]}`;
    if (location.hash.slice(1) !== name) setHash(name);
    if (scroll) window.scrollTo(0, 0);

    const active = tabs.find(tab => tab.dataset.tab === name);
    if (active && active.scrollIntoView && window.innerWidth <= 820) {
      active.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  tabs.forEach(tab => {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;

    tab.addEventListener('click', () => activate(tab.dataset.tab));

    tab.addEventListener('keydown', event => {
      const index = names.indexOf(tab.dataset.tab);
      let next = null;
      if (event.key === 'ArrowRight') next = (index + 1) % names.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + names.length) % names.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = names.length - 1;
      if (next !== null) {
        event.preventDefault();
        activate(names[next], { focus: true });
      }
    });
  });

  window.addEventListener('hashchange', () => {
    activate(location.hash.slice(1), { scroll: true });
  });

  activate(location.hash.slice(1) || 'overview', { scroll: false });

  /* ---- syntax highlighting ------------------------------------------------ */

  const KEYWORDS = [
    'export', 'func', 'let', 'mut', 'if', 'else', 'while', 'for', 'in', 'return',
    'type', 'enum', 'match', 'impl', 'class', 'interface', 'errors', 'raise',
    'rescue', 'after_err', 'after', 'macro', 'quote', 'unquote', 'use', 'static',
    'as', 'and', 'or', 'not', 'loop', 'break', 'continue', 'otherwise', 'self',
    'const', 'true', 'false', 'none', 'do', 'any', 'extern', 'void'
  ].join('|');

  const TYPES = 'int|uint|u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64|bool|byte|void|str';

  const TOKEN = new RegExp(
    String.raw`(#[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])*')|\b(${KEYWORDS})\b|\b(${TYPES})\b|(\$[A-Za-z_]\w*)|\b(0x[0-9a-fA-F]+|\d+)\b`,
    'gm'
  );

  function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlight(source) {
    return escapeHtml(source).replace(
      TOKEN,
      (match, comment, string, character, keyword, type, intrinsic, number) => {
        if (comment) return `<span class="c">${comment}</span>`;
        if (string) return `<span class="s">${string}</span>`;
        if (character) return `<span class="s">${character}</span>`;
        if (keyword) return `<span class="k">${keyword}</span>`;
        if (type) return `<span class="t">${type}</span>`;
        if (intrinsic) return `<span class="i">${intrinsic}</span>`;
        if (number) return `<span class="n">${number}</span>`;
        return match;
      }
    );
  }

  document.querySelectorAll('code[data-lang="solidify"]').forEach(code => {
    code.innerHTML = highlight(code.textContent);
  });

  /* ---- copy buttons ------------------------------------------------------- */

  document.querySelectorAll('pre').forEach(pre => {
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
      } catch (_) {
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
})();
