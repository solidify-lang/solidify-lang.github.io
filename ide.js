(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const editor = $('ide-editor');
  const hl = $('ide-hl');
  const codeEl = hl.querySelector('code');
  const gutter = $('ide-gutter');
  const filesEl = $('ide-files');
  const tabsEl = $('ide-tabs');
  const out = $('ide-out');
  const acBox = $('ide-ac');
  const posEl = $('ide-pos');
  const fileEl = $('ide-file');
  const statusEl = $('ide-status');
  const timeEl = $('ide-time');
  const shell = $('ide-shell');
  const wrap = $('ide-wrap');
  const consoleEl = $('ide-console');
  const splitter = $('ide-splitter');
  const runBtn = $('ide-run');
  const toggle = $('ide-toggle');
  const backdrop = $('ide-backdrop');
  const picker = $('ide-pick');
  const modsEl = $('ide-mods');
  const STORE = 'solidify-studio-v1';
  const VM_KEY = 'solidify-studio-vm';
  const FONT_KEY = 'solidify-studio-font';
  const COMPACT_KEY = 'solidify-studio-compact';

  const originals = (window.SolidifyPrograms || []).map((p) => ({ name: p.name, code: p.code }));
  let files = {};
  let open = [];
  let active = null;
  let running = false;
  let fontPx = null;
  let compact = false;
  let mode = 'vm';
  try {
    const savedMode = store.getItem(VM_KEY);
    if (savedMode === 'vm' || savedMode === 'turbo') mode = savedMode;
  } catch (e) {}

  try {
    const savedFont = parseInt(store.getItem(FONT_KEY), 10);
    if (!isNaN(savedFont) && savedFont >= 10 && savedFont <= 22) fontPx = savedFont;
  } catch (e) {}
  if (fontPx === null) fontPx = window.innerWidth <= 900 ? 14 : 13;
  try { compact = store.getItem(COMPACT_KEY) === '1'; } catch (e) {}

  function applyView() {
    document.documentElement.style.setProperty('--editor-font', fontPx + 'px');
    document.documentElement.style.setProperty('--editor-line', Math.round(fontPx * 1.62) + 'px');
    document.body.classList.toggle('compact', compact);
  }

  function changeFont(delta) {
    fontPx = Math.max(10, Math.min(22, fontPx + delta));
    try { store.setItem(FONT_KEY, String(fontPx)); } catch (e) {}
    applyView();
  }

  function toggleCompact() {
    compact = !compact;
    try { store.setItem(COMPACT_KEY, compact ? '1' : '0'); } catch (e) {}
    applyView();
  }

  const WORDS = [
    'export', 'extern', 'func', 'let', 'mut', 'if', 'else', 'while', 'do', 'for', 'in',
    'loop', 'break', 'continue', 'return', 'match', 'otherwise', 'type', 'enum', 'class',
    'interface', 'impl', 'errors', 'static', 'macro', 'quote', 'unquote', 'use', 'as',
    'and', 'or', 'not', 'raise', 'rescue', 'after', 'after_err', 'self', 'const', 'true',
    'false', 'none', 'any', 'void', 'int', 'uint', 'u8', 'u16', 'u32', 'u64', 'usize',
    'i8', 'i16', 'i32', 'i64', 'f32', 'f64', 'bool', 'byte', 'str'
  ];
  const INTRINSICS = [
    '$alloc', '$push', '$len', '$peek8', '$poke8', '$peek32', '$poke32', '$peek64',
    '$poke64', '$copy', '$read', '$write', '$open', '$close', '$exit', '$print',
    '$println', '$add_wrap', '$sub_wrap', '$mul_wrap'
  ];
  const STDLIB = [
    'print', 'println', 'print_int', 'eprint', 'eprintln', 'str_len', 'str_eq',
    'starts_with', 'parse_int', 'abs', 'min', 'max', 'clamp', 'gcd', 'pow', 'is_prime',
    'sort', 'sum', 'mem_zero', 'mem_copy', 'words_copy', 'assert_eq', 'require',
    'buf_new', 'buf_put8', 'buf_put32', 'buf_put64', 'buf_put_bytes', 'buf_put_cstr',
    'buf_patch32', 'buf_patch64'
  ];
  const SNIPPETS = [
    ['main', 'export func main() -> int {\n  |\n  return 0;\n}'],
    ['func', 'func name() -> int {\n  |\n  return 0;\n}'],
    ['for-range', 'for i in 0..n {\n  |\n}'],
    ['for-each', 'for v in xs {\n  |\n}'],
    ['for-index', 'for i, v in xs {\n  |\n}'],
    ['while', 'while cond : (i += 1) {\n  |\n}'],
    ['struct', 'type Name = { field: int };'],
    ['enum', 'type Name = enum {\n  A,\n  B(value: int),\n};'],
    ['class', 'class Name {\n  field: int;\n}'],
    ['impl', 'impl Name {\n  func method(self: *Name) -> int {\n    |\n  }\n}'],
    ['match', 'match x {\n  A => { | },\n  otherwise => { },\n}'],
    ['use', 'use "std/io";\nuse "std/math";']
  ];
  const MODULES = ['std/io', 'std/str', 'std/math', 'std/sort', 'std/mem', 'std/assert', 'std/buf'];
  const MEMBERS = ['len', 'area', 'sum', 'sort', 'str_len', 'str_eq', 'parse_int'];
  const CANDIDATES = [];
  for (const w of WORDS) CANDIDATES.push({ label: w, insert: w, detail: 'keyword' });
  for (const i of INTRINSICS) CANDIDATES.push({ label: i, insert: i + '(', detail: 'intrinsic' });
  for (const s of STDLIB) CANDIDATES.push({ label: s, insert: s + '(', detail: 'std' });
  for (const [label, insert] of SNIPPETS) CANDIDATES.push({ label: label, insert: insert, detail: 'snippet' });

  let acList = [];
  let acIndex = 0;
  let acStart = 0;

  function loadState() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { saved = null; }
    const codes = (saved && saved.codes) || {};
    for (const p of originals) {
      files[p.name] = { code: typeof codes[p.name] === 'string' ? codes[p.name] : p.code, orig: p.code };
    }
    if (saved && Array.isArray(saved.list)) {
      for (const n of saved.list) {
        if (!(n in files) && typeof codes[n] === 'string') files[n] = { code: codes[n], orig: '' };
      }
    }
  }

  function saveState() {
    const codes = {};
    const list = Object.keys(files);
    for (const n of list) codes[n] = files[n].code;
    try { localStorage.setItem(STORE, JSON.stringify({ codes: codes, list: list })); } catch (e) {}
  }

  function renderFiles() {
    filesEl.innerHTML = '';
    for (const n of Object.keys(files)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'file-item' + (n === active ? ' active' : '');
      const dot = document.createElement('span');
      dot.className = 'dot';
      const label = document.createElement('span');
      label.textContent = n;
      b.append(dot, label);
      if (files[n].code !== files[n].orig) {
        const dirty = document.createElement('span');
        dirty.className = 'dirty';
        dirty.textContent = '•';
        b.appendChild(dirty);
      }
      b.addEventListener('click', () => openFile(n));
      filesEl.appendChild(b);
    }
    modsEl.innerHTML = '';
    for (const n of Object.keys(files).filter((k) => k.startsWith('mod:'))) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'file-item' + (n === active ? ' active' : '');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = 'var(--blue)';
      const label = document.createElement('span');
      label.textContent = n.slice(4);
      b.append(dot, label);
      b.addEventListener('click', () => openFile(n));
      modsEl.appendChild(b);
    }
    renderPicker();
  }

  function renderPicker() {
    picker.innerHTML = '';
    for (const n of Object.keys(files)) {
      const option = document.createElement('option');
      option.value = n;
      option.textContent = n;
      picker.appendChild(option);
    }
    if (active) {
      const chosen = Array.from(picker.children).find((o) => o.value === active);
      if (chosen) { try { chosen.selected = true; } catch (e) {} }
    }
    try { picker.value = active || ''; } catch (e) {}
  }

  function setDrawer(show) {
    document.body.classList.toggle('drawer-open', !!show);
  }

  function renderTabs() {
    tabsEl.innerHTML = '';
    for (const n of open) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab' + (n === active ? ' active' : '');
      const label = document.createElement('span');
      label.textContent = n;
      const x = document.createElement('span');
      x.className = 'x';
      x.textContent = '×';
      x.title = 'Close';
      x.addEventListener('click', (e) => { e.stopPropagation(); closeTab(n); });
      b.append(label, x);
      b.addEventListener('click', () => openFile(n));
      tabsEl.appendChild(b);
    }
  }

  function render() {
    codeEl.innerHTML = window.SolidifySite.highlight(editor.value) + '\n';
    const lines = editor.value.split('\n').length;
    let g = '';
    for (let i = 1; i <= lines; i++) g += i + '\n';
    gutter.textContent = g;
    syncScroll();
    updatePos();
  }

  function syncScroll() {
    hl.scrollTop = editor.scrollTop;
    hl.scrollLeft = editor.scrollLeft;
    gutter.scrollTop = editor.scrollTop;
  }

  function updatePos() {
    const lines = editor.value.slice(0, editor.selectionStart).split('\n');
    posEl.textContent = 'Ln ' + lines.length + ', Col ' + (lines[lines.length - 1].length + 1);
  }

  function openFile(name, focus) {
    if (!files[name]) return;
    setDrawer(false);
    active = name;
    if (!open.includes(name)) open.push(name);
    editor.value = files[name].code;
    fileEl.textContent = name;
    renderFiles();
    renderTabs();
    render();
    closeAc();
    if (focus !== false) editor.focus();
  }

  function closeTab(name) {
    const i = open.indexOf(name);
    if (i < 0) return;
    open.splice(i, 1);
    if (active === name) active = open[Math.max(0, i - 1)] || null;
    editor.value = active ? files[active].code : '';
    fileEl.textContent = active || '—';
    renderFiles();
    renderTabs();
    render();
    closeAc();
  }

  function closeAc() {
    acList = [];
    acBox.hidden = true;
    acBox.innerHTML = '';
  }

  function caretWord() {
    const pos = editor.selectionStart;
    const before = editor.value.slice(0, pos);
    const m = before.match(/[A-Za-z_$][A-Za-z0-9_$]*$/);
    return { frag: m ? m[0] : '', start: pos - (m ? m[0].length : 0) };
  }

  function updateAc() {
    const pos = editor.selectionStart;
    const before = editor.value.slice(0, pos);
    if (/use\s+"[^"]*$/.test(before)) {
      const frag = before.slice(before.lastIndexOf('"') + 1);
      acStart = pos - frag.length;
      acList = MODULES.filter((m) => m.startsWith(frag)).slice(0, 8).map((m) => ({ label: m, insert: m + '";', detail: 'module' }));
      if (acList.length) { acIndex = 0; renderAc(); return; }
      closeAc(); return;
    }
    if (/\.\s*[A-Za-z_]*$/.test(before)) {
      const frag = (before.match(/\.([A-Za-z_]*)$/) || [])[1] || '';
      acStart = pos - frag.length;
      acList = MEMBERS.filter((m) => m.startsWith(frag)).slice(0, 8).map((m) => ({ label: m, insert: m, detail: 'member' }));
      if (acList.length) { acIndex = 0; renderAc(); return; }
      closeAc(); return;
    }
    const cw = caretWord();
    if (cw.frag.length === 0) { closeAc(); return; }
    acStart = cw.start;
    acList = CANDIDATES.filter((c) => c.label.startsWith(cw.frag) && c.label !== cw.frag).slice(0, 8);
    if (acList.length === 0) { closeAc(); return; }
    acIndex = 0;
    renderAc();
  }

  function renderAc() {
    acBox.innerHTML = acList.map((c, i) =>
      '<button type="button" class="ac-item' + (i === acIndex ? ' on' : '') + '" data-i="' + i + '">' +
      '<span class="ac-label">' + c.label + '</span><span class="ac-detail">' + c.detail + '</span></button>'
    ).join('');
    acBox.querySelectorAll('.ac-item').forEach((el) => {
      el.addEventListener('mousedown', (e) => { e.preventDefault(); acceptAc(parseInt(el.dataset.i, 10)); });
    });
    positionAc();
    acBox.hidden = false;
  }

  function positionAc() {
    const upto = editor.value.slice(0, editor.selectionStart);
    const lines = upto.split('\n');
    const line = lines.length - 1;
    const col = lines[line].length;
    const cs = (typeof getComputedStyle === 'function' ? getComputedStyle(editor) : { lineHeight: '21px', paddingTop: '14px', paddingLeft: '18px', font: '13px monospace' });
    const lh = parseFloat(cs.lineHeight) || 21;
    const pt = parseFloat(cs.paddingTop) || 14;
    const pl = parseFloat(cs.paddingLeft) || 18;
    let ch = 8;
    try {
      const cv = document.createElement('canvas').getContext('2d');
      cv.font = cs.font;
      ch = Math.max(1, cv.measureText('M').width);
    } catch (e) {}
    let x = pl + col * ch - editor.scrollLeft;
    let y = pt + (line + 1) * lh - editor.scrollTop + 3;
    x = Math.max(0, Math.min(x, wrap.clientWidth - 300));
    y = Math.max(0, Math.min(y, wrap.clientHeight - acBox.offsetHeight - 6));
    acBox.style.left = x + 'px';
    acBox.style.top = y + 'px';
  }

  function acceptAc(index) {
    const cand = acList[index === undefined ? acIndex : index];
    if (!cand) return;
    const pos = editor.selectionStart;
    let insert = cand.insert;
    let caret = null;
    const bar = insert.indexOf('|');
    if (bar >= 0) {
      caret = bar;
      insert = insert.slice(0, bar) + insert.slice(bar + 1);
    }
    editor.setRangeText(insert, acStart, pos, 'end');
    if (caret !== null) {
      const np = acStart + caret;
      editor.setSelectionRange(np, np);
    }
    closeAc();
    changed();
    editor.focus();
  }

  function changed() {
    if (active) files[active].code = editor.value;
    saveState();
    render();
    renderFiles();
  }

  function toggleComment() {
    const s = editor.selectionStart;
    const e = editor.selectionEnd;
    const first = editor.value.lastIndexOf('\n', s - 1) + 1;
    let last = editor.value.indexOf('\n', e);
    if (last < 0) last = editor.value.length;
    const block = editor.value.slice(first, last);
    const lines = block.split('\n');
    const allCommented = lines.every((l) => /^\s*#/.test(l));
    const next = lines.map((l) => {
      if (allCommented) return l.replace(/^(\s*)# ?/, '$1');
      return l.replace(/^(\s*)/, '$1# ');
    }).join('\n');
    editor.setRangeText(next, first, last, 'end');
    changed();
  }

  function makeHost() {
    let stdout = '';
    let stderr = '';
    return {
      writeStdout: (t) => { stdout += t; },
      writeStderr: (t) => { stderr += t; },
      stdoutText: () => stdout,
      stderrText: () => stderr,
      read: () => -1,
      writeFd: () => -1,
      open: () => -1,
      close: () => {},
      baseDir: '',
      loadModule: async (path) => {
        const key = path.replace(/\.sld$/, '');
        const mods = (window.SolidifyStd || {}).modules || {};
        if (key in mods) return mods[key];
        if (key.startsWith('std/')) {
          const wanted = key.slice(4);
          for (const n of Object.keys(files)) {
            if (n.startsWith('mod:') && n.slice(4).replace(/\.sld$/, '') === wanted) return files[n].code;
          }
        }
        throw new Error('module ' + path + ' is not available here');
      }
    };
  }

  let compiledImage = null;
  let lastRunText = '';
  let showBytecode = false;

  function hexDump(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 16) {
      let row = i.toString(16).padStart(6, '0') + '  ';
      for (let j = 0; j < 16; j++) row += (i + j < bytes.length ? bytes[i + j].toString(16).padStart(2, '0') : '  ') + ' ';
      s += row + '\n';
    }
    return s;
  }

  function displayConsole() {
    out.textContent = showBytecode && compiledImage
      ? hexDump(compiledImage.binary) + '\n' + compiledImage.funcs.length + ' functions · ' + compiledImage.constants.length + ' constants · ' + compiledImage.names.length + ' names\n'
      : lastRunText;
  }

  async function compileProgram() {
    const host = makeHost();
    try {
      compiledImage = await window.SolidifyVM.compile(editor.value, host);
      showBytecode = true;
      displayConsole();
      statusEl.textContent = 'compiled';
      statusEl.className = 'ok';
    } catch (e) {
      showBytecode = false;
      lastRunText = 'compile error: ' + (e && e.message ? e.message : String(e));
      displayConsole();
      statusEl.textContent = 'compile error';
      statusEl.className = 'err';
    }
  }

  function printResult(host, message, ms, error) {
    const text = host.stdoutText();
    if (text) out.textContent = text;
    const errText = host.stderrText();
    if (errText) out.textContent += '\n[stderr]\n' + errText;
    const line = document.createElement('div');
    line.className = error ? 'err' : 'ok';
    line.textContent = '\n' + message;
    out.appendChild(line);
    timeEl.textContent = ms + ' ms';
    lastRunText = out.textContent;
    showBytecode = false;
    displayConsole();
    out.scrollTop = out.scrollHeight;
  }

  async function runProgram() {
    if (running || !active) return;
    running = true;
    runBtn.disabled = true;
    statusEl.textContent = 'running…';
    statusEl.className = '';
    const host = makeHost();
    const t0 = performance.now();
    try {
      let exit;
      let used = mode;
      if (mode === 'turbo') {
        try {
          exit = await window.SolidifyTurbo.run(editor.value, host, { cache: true });
        } catch (e) {
          exit = await window.SolidifyVM.run(editor.value, host);
          used = 'bytecode (turbo fallback)';
        }
      } else if (mode === 'vm') {
        exit = await window.SolidifyVM.run(editor.value, host);
      } else {
        exit = await window.SolidifyPlayground.run(editor.value, host);
      }
      const label = used === 'interp' ? 'interpreter' : used === 'vm' ? 'bytecode VM' : used;
      printResult(host, 'exit ' + exit + ' · ' + label, Math.round(performance.now() - t0), false);
      statusEl.textContent = 'exit ' + exit;
      statusEl.className = 'ok';
    } catch (e) {
      printResult(host, e && e.message ? e.message : String(e), Math.round(performance.now() - t0), true);
      statusEl.textContent = 'error';
      statusEl.className = 'err';
    } finally {
      running = false;
      runBtn.disabled = false;
    }
  }

  function newFile() {
    let i = 1;
    let name;
    do { name = 'untitled-' + i + '.sld'; i++; } while (files[name]);
    files[name] = { code: 'export func main() -> int {\n    \n    return 0;\n}', orig: '' };
    saveState();
    openFile(name);
  }

  function newModule() {
    let i = 1;
    let name;
    do { name = 'mod:custom' + i + '.sld'; i++; } while (files[name]);
    files[name] = {
      code: 'export func double(x: int) -> int {\n    return x * 2;\n}',
      orig: ''
    };
    saveState();
    openFile(name);
  }

  function setMode(next) {
    mode = next;
    try { store.setItem(VM_KEY, mode); } catch (e) {}
    const label = mode === 'turbo' ? 'Mode: turbo' : mode === 'vm' ? 'Mode: bytecode' : 'Mode: interpreter';
    for (const id of ['ide-mode-vm', 'ide-mode-vm2']) {
      const b = $(id);
      if (!b) continue;
      b.textContent = label;
      b.classList.toggle('active', mode !== 'interp');
    }
  }

  function resetAll() {
    const kept = {};
    for (const n of Object.keys(files)) if (n.startsWith('mod:')) kept[n] = files[n];
    files = kept;
    for (const p of originals) files[p.name] = { code: p.code, orig: p.code };
    open = [];
    saveState();
    openFile(originals[0].name, false);
    out.textContent = '';
    const info = document.createElement('span');
    info.className = 'info';
    info.textContent = 'Reset to the original programs.';
    out.appendChild(info);
    statusEl.textContent = 'ready';
    statusEl.className = '';
    timeEl.textContent = '';
  }

  editor.addEventListener('input', () => { changed(); updateAc(); });
  editor.addEventListener('keyup', updatePos);
  editor.addEventListener('click', () => { updatePos(); closeAc(); });
  editor.addEventListener('scroll', () => { syncScroll(); if (!acBox.hidden) positionAc(); });

  editor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runProgram(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveState();
      statusEl.textContent = 'saved';
      statusEl.className = 'ok';
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); toggleComment(); return; }
    if (!acBox.hidden && acList.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); acIndex = (acIndex + 1) % acList.length; renderAc(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); acIndex = (acIndex - 1 + acList.length) % acList.length; renderAc(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); acceptAc(); return; }
      if (e.key === 'Escape') { closeAc(); return; }
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end');
      changed();
      return;
    }
    if (e.key === 'Enter') {
      const pos = editor.selectionStart;
      const lineStart = editor.value.lastIndexOf('\n', pos - 1) + 1;
      const line = editor.value.slice(lineStart, pos);
      const indent = (line.match(/^\s*/) || [''])[0];
      const extra = /\{\s*$/.test(line) ? '  ' : '';
      editor.setRangeText('\n' + indent + extra, pos, editor.selectionEnd, 'end');
      changed();
      return;
    }
    const pairs = { '(': ')', '[': ']', '{': '}', '"': '"' };
    if (pairs[e.key] && editor.selectionStart === editor.selectionEnd) {
      e.preventDefault();
      const pos = editor.selectionStart;
      editor.setRangeText(e.key + pairs[e.key], pos, pos, 'end');
      editor.setSelectionRange(pos + 1, pos + 1);
      changed();
    }
  });

  runBtn.addEventListener('click', runProgram);
  toggle.addEventListener('click', () => setDrawer(!document.body.classList.contains('drawer-open')));
  backdrop.addEventListener('click', () => setDrawer(false));
  picker.addEventListener('change', () => openFile(picker.value));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) setDrawer(false);
  });
  $('ide-clear').addEventListener('click', () => {
    showBytecode = false;
    lastRunText = '';
    out.textContent = '';
    statusEl.textContent = 'ready';
    statusEl.className = '';
    timeEl.textContent = '';
  });
  $('ide-new').addEventListener('click', newFile);
  $('ide-add').addEventListener('click', newFile);
  $('ide-mod-add').addEventListener('click', newModule);
  $('ide-reset').addEventListener('click', resetAll);
  $('ide-reset2').addEventListener('click', resetAll);
  for (const id of ['ide-compile', 'ide-compile2']) $(id).addEventListener('click', compileProgram);
  for (const id of ['ide-bytecode', 'ide-bytecode2']) $(id).addEventListener('click', () => {
    showBytecode = !showBytecode;
    displayConsole();
  });
  for (const id of ['ide-fdec', 'ide-fdec2']) $(id).addEventListener('click', () => changeFont(-1));
  for (const id of ['ide-finc', 'ide-finc2']) $(id).addEventListener('click', () => changeFont(1));
  for (const id of ['ide-compact', 'ide-compact2']) $(id).addEventListener('click', toggleCompact);
  for (const id of ['ide-mode-vm', 'ide-mode-vm2']) $(id).addEventListener('click', () => {
    setMode(mode === 'interp' ? 'vm' : mode === 'vm' ? 'turbo' : 'interp');
  });

  let dragging = false;
  splitter.addEventListener('pointerdown', (e) => { dragging = true; splitter.setPointerCapture(e.pointerId); e.preventDefault(); });
  splitter.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const h = Math.max(90, Math.min(window.innerHeight - 230, window.innerHeight - e.clientY - 28));
    consoleEl.style.height = h + 'px';
  });
  splitter.addEventListener('pointerup', () => { dragging = false; });
  splitter.addEventListener('pointercancel', () => { dragging = false; });

  applyView();
  setMode(mode);
  loadState();
  const requested = new URLSearchParams(location.search).get('file');
  const start = requested && files[requested] ? requested : (originals[0] && originals[0].name);
  openFile(start, false);
  const info = document.createElement('span');
  info.className = 'info';
  info.textContent = 'Ready. Press Run or Ctrl+Enter. Pick a file on the left to explore.';
  out.appendChild(info);
})();
