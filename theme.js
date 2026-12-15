(function () {
  'use strict';
  const css = `
:root {
  --bg: #0e131b;
  --bg-soft: #121924;
  --panel: #161e2a;
  --panel-2: #1b2431;
  --line: #26313f;
  --line-soft: #1e2834;
  --ink: #e9eef6;
  --muted: #9aa9bb;
  --dim: #6f7f92;
  --warm: #ffb877;
  --warm-soft: #ffd8ab;
  --teal: #63d6b7;
  --blue: #7db4ff;
  --pink: #ff8fa8;
  --red: #ff7b7b;
  --radius: 16px;
  --editor-font: 13px;
  --editor-line: 21px;
  --mono: ui-monospace, "SFMono-Regular", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  --sans: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  font-family: var(--sans);
  color: var(--ink);
  background: var(--bg);
  background-image:
    radial-gradient(900px 520px at 12% -10%, rgba(255,184,119,.10), transparent 60%),
    radial-gradient(800px 500px at 92% 4%, rgba(99,214,183,.09), transparent 60%);
  background-attachment: fixed;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}
a { color: inherit; text-decoration: none; }
button, select, textarea, input { font: inherit; }
button { cursor: pointer; }
code, pre { font-family: var(--mono); }
.wrap { width: min(1180px, calc(100% - 48px)); margin: 0 auto; }
.site-header {
  position: sticky; top: 0; z-index: 40;
  background: rgba(14,19,27,.82);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--line-soft);
}
.header-inner {
  width: min(1180px, calc(100% - 48px));
  min-height: 64px;
  margin: 0 auto;
  display: flex; align-items: center; gap: 26px;
}
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 1.08rem; letter-spacing: -.02em; }
.brand-mark {
  width: 30px; height: 30px; border-radius: 10px;
  display: grid; place-items: center;
  background: linear-gradient(135deg, var(--warm), #ff8f6b);
  color: #231607; font-weight: 900; font-size: 1rem;
  box-shadow: 0 6px 18px rgba(255,184,119,.22);
}
.nav { display: flex; align-items: center; gap: 4px; flex: 1; flex-wrap: wrap; }
.nav a {
  padding: 7px 12px; border-radius: 9px; color: var(--muted);
  font-size: .92rem; transition: color .15s, background .15s;
}
.nav a:hover { color: var(--ink); background: rgba(255,255,255,.05); }
.nav a.active { color: var(--warm-soft); background: rgba(255,184,119,.10); }
.header-actions { display: flex; align-items: center; gap: 10px; }
.gh-link {
  display: inline-flex; align-items: center; gap: 7px;
  padding: 7px 12px; border: 1px solid var(--line); border-radius: 10px;
  color: var(--muted); font-size: .9rem; transition: border-color .15s, color .15s;
}
.gh-link:hover { color: var(--ink); border-color: var(--warm); }
.gh-link svg { width: 16px; height: 16px; }
.hero { display: grid; grid-template-columns: 1.05fr .95fr; gap: 64px; align-items: center; padding: 84px 0 70px; }
.eyebrow {
  display: inline-flex; align-items: center; gap: 8px;
  color: var(--warm); font-size: .78rem; font-weight: 700;
  letter-spacing: .14em; text-transform: uppercase; margin: 0 0 18px;
}
.pulse { width: 8px; height: 8px; border-radius: 50%; background: var(--teal); box-shadow: 0 0 0 5px rgba(99,214,183,.13); }
h1, h2, h3 { letter-spacing: -.035em; line-height: 1.15; margin: 0 0 16px; }
h1 { font-size: clamp(2.5rem, 5.4vw, 4.2rem); font-weight: 800; }
h2 { font-size: clamp(1.7rem, 3.2vw, 2.4rem); font-weight: 750; }
h3 { font-size: 1.12rem; font-weight: 700; }
p { margin: 0 0 14px; color: var(--muted); }
.grad { background: linear-gradient(100deg, var(--warm), var(--pink) 55%, var(--blue)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lede { font-size: 1.08rem; line-height: 1.75; max-width: 62ch; color: #b9c6d6; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin: 28px 0 36px; }
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 11px 18px; border-radius: 11px; border: 1px solid var(--line);
  background: var(--panel); color: var(--ink); font-weight: 600; font-size: .93rem;
  transition: transform .14s, border-color .14s, background .14s;
}
.btn:hover { transform: translateY(-2px); border-color: #3a4757; }
.btn.primary {
  background: linear-gradient(135deg, var(--warm), #ff9d70);
  color: #2a1808; border-color: transparent;
  box-shadow: 0 10px 26px rgba(255,184,119,.20);
}
.btn.primary:hover { box-shadow: 0 14px 32px rgba(255,184,119,.28); }
.btn.small { padding: 7px 12px; font-size: .82rem; border-radius: 9px; }
.btn:disabled { opacity: .5; cursor: not-allowed; transform: none; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin: 0; }
.stats div { border-left: 2px solid var(--line); padding-left: 14px; }
.stats dt { font-size: 1.6rem; font-weight: 800; color: var(--ink); line-height: 1.1; }
.stats dd { margin: 4px 0 0; font-size: .78rem; color: var(--dim); }
.code-card {
  background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
  overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.35);
}
.code-head, .code-foot {
  display: flex; align-items: center; justify-content: space-between;
  padding: 11px 16px; font-size: .8rem; color: var(--dim);
  background: rgba(255,255,255,.02);
}
.code-head { border-bottom: 1px solid var(--line-soft); }
.code-foot { border-top: 1px solid var(--line-soft); }
.code-head .file { color: var(--warm-soft); font-family: var(--mono); }
.lights { display: flex; gap: 6px; }
.lights i { width: 9px; height: 9px; border-radius: 50%; background: #3a4654; }
.lights i:first-child { background: #ff8f6b; }
.lights i:nth-child(2) { background: #ffd07a; }
.lights i:last-child { background: var(--teal); }
.code-card pre { margin: 0; padding: 20px 18px; overflow: auto; font-size: .86rem; line-height: 1.75; }
.code-card pre code { color: #cdd8e6; }
.code-foot .ok { color: var(--teal); font-weight: 700; }
.code-caption { margin-top: 14px; font-size: .82rem; color: var(--dim); text-align: center; }
.c, .k, .t, .i, .n, .s, .h-c, .h-k, .h-t, .h-i, .h-n, .h-s, .h-f, .h-g, .h-o, .h-v, .h-p { border-radius: 3px; }
.c, .h-c { color: #6c7d90; font-style: italic; }
.k, .h-k { color: var(--pink); }
.t, .h-t { color: var(--blue); }
.i, .h-i { color: var(--warm); }
.n, .h-n { color: #c3a6ff; }
.s, .h-s { color: var(--teal); }
.f, .h-f { color: #8fd4ff; }
.g, .h-g { color: #ffd27f; }
.o, .h-o { color: #a8b9cc; }
.v, .h-v { color: #d7e2ef; }
.p, .h-p { color: #9aabbd; }
.hl-pre .active-line { background: rgba(255,255,255,.045); display: block; margin: 0 -18px; padding: 0 18px; }
.editor .match-bracket { color: var(--warm); }
.feature-grid, .card-grid, .example-grid, .module-grid { display: grid; gap: 18px; }
.feature-grid { grid-template-columns: repeat(3, 1fr); padding-bottom: 30px; }
.feature, .card, .example-card, .module-card {
  background: var(--panel); border: 1px solid var(--line-soft); border-radius: 14px;
  padding: 22px; transition: transform .16s, border-color .16s;
}
.feature:hover, .card:hover, .example-card:hover, .module-card:hover { transform: translateY(-3px); border-color: #354354; }
.fnum { font-family: var(--mono); font-size: .75rem; color: var(--warm); letter-spacing: .1em; }
.feature p, .card p, .example-card p, .module-card p { font-size: .92rem; margin-bottom: 0; }
.card-grid { grid-template-columns: repeat(2, 1fr); }
.card.wide { grid-column: 1 / -1; }
.card pre, .example-card pre, .split pre, .snippet pre {
  background: #0c1119; border: 1px solid var(--line-soft); border-radius: 10px;
  padding: 16px; overflow: auto; font-size: .82rem; line-height: 1.7;
}
.card pre { margin: 14px 0 0; }
.section { padding: 58px 0; border-top: 1px solid var(--line-soft); }
.section-head { max-width: 720px; margin-bottom: 30px; }
.section-head h2 { margin-bottom: 12px; }
.split { display: grid; grid-template-columns: 1fr 1fr; gap: 26px; align-items: start; }
.split pre { margin: 0; }
.notes { display: grid; gap: 12px; }
.note { display: flex; gap: 14px; align-items: flex-start; }
.note-k { font-family: var(--mono); font-size: .75rem; color: var(--warm); padding-top: 3px; }
.note p { margin: 0; font-size: .9rem; }
.status-strip {
  display: flex; align-items: center; justify-content: space-between; gap: 20px;
  padding: 18px 22px; border-radius: 14px; margin: 10px 0 70px;
  background: linear-gradient(100deg, rgba(99,214,183,.10), rgba(255,184,119,.07));
  border: 1px solid rgba(99,214,183,.22); font-size: .88rem; color: var(--muted);
}
.status-left { color: var(--ink); font-weight: 650; }
.status-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--teal); margin-right: 8px; box-shadow: 0 0 0 5px rgba(99,214,183,.12); }
.page-head { padding: 70px 0 44px; }
.pill-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 26px; }
.pill { padding: 5px 11px; border-radius: 999px; background: var(--panel-2); border: 1px solid var(--line); color: var(--muted); font-size: .78rem; font-family: var(--mono); }
.table-wrap { overflow: auto; margin-top: 14px; border: 1px solid var(--line-soft); border-radius: 10px; }
table { width: 100%; border-collapse: collapse; font-size: .88rem; }
th, td { text-align: left; padding: 11px 14px; border-bottom: 1px solid var(--line-soft); }
th { color: var(--dim); font-size: .74rem; text-transform: uppercase; letter-spacing: .08em; background: rgba(255,255,255,.02); }
td { color: var(--muted); }
tr:last-child td { border-bottom: 0; }
td code, p code, li code, .chapter-note code { color: var(--warm-soft); background: rgba(255,184,119,.08); padding: 2px 6px; border-radius: 5px; font-size: .88em; }
.ticks { list-style: none; padding: 0; margin: 10px 0 0; }
.ticks li { position: relative; padding-left: 22px; margin-bottom: 8px; font-size: .9rem; color: var(--muted); }
.ticks li:before { content: "✓"; position: absolute; left: 0; color: var(--teal); }
.chapter-note {
  margin-top: 24px; padding: 16px 18px; border-radius: 12px;
  background: rgba(125,180,255,.07); border: 1px solid rgba(125,180,255,.18);
  font-size: .9rem; color: var(--muted);
}
.chapter-note strong { color: var(--blue); }
.example-grid { grid-template-columns: repeat(3, 1fr); }
.tag { display: inline-block; padding: 4px 10px; border-radius: 999px; background: rgba(255,184,119,.12); color: var(--warm); font-size: .72rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin-bottom: 14px; }
.example-card pre { margin: 14px 0 0; }
.example-card h3 { margin-bottom: 8px; }
.module-grid { grid-template-columns: repeat(3, 1fr); }
.module-card h3 { color: var(--blue); font-family: var(--mono); font-size: 1rem; }
.module-card ul { margin: 12px 0 0; padding-left: 18px; color: var(--muted); font-size: .86rem; }
.module-card li { margin-bottom: 5px; }
.pipeline { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; list-style: none; padding: 0; margin: 0 0 36px; }
.pipeline li { padding: 9px 14px; border-radius: 10px; background: var(--panel); border: 1px solid var(--line); font-family: var(--mono); font-size: .82rem; }
.pipeline .arrow { border: 0; background: none; color: var(--dim); padding: 0 4px; }
.pipeline .out { border-color: var(--warm); color: var(--warm); }
.timeline { list-style: none; padding: 0; margin: 0; }
.timeline li { display: grid; grid-template-columns: 110px 1fr; gap: 24px; padding: 22px 0; border-top: 1px solid var(--line-soft); }
.timeline .when { font-family: var(--mono); font-size: .8rem; color: var(--warm); padding-top: 4px; }
.timeline h3 { margin-bottom: 8px; }
.timeline p { margin-bottom: 0; }
.snippet { border: 1px solid var(--line-soft); border-radius: 14px; background: var(--panel); overflow: hidden; }
.snippet-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-bottom: 1px solid var(--line-soft); }
.snippet-head .name { font-family: var(--mono); color: var(--warm-soft); font-size: .85rem; }
.snippet pre { margin: 0; border: 0; border-radius: 0; background: #0c1119; }
.snippet-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; border-top: 1px solid var(--line-soft); }
.snippet-out { color: var(--teal); font-family: var(--mono); font-size: .78rem; white-space: pre-wrap; max-height: 90px; overflow: auto; }
.snippet-out.error { color: var(--red); }
.site-footer { border-top: 1px solid var(--line-soft); padding: 34px 0 54px; margin-top: 30px; color: var(--dim); font-size: .85rem; }
.footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap; }
.footer-inner a { color: var(--muted); }
.copy-btn {
  position: absolute; top: 8px; right: 8px; z-index: 2;
  padding: 4px 8px; border-radius: 6px; border: 1px solid var(--line);
  background: var(--panel-2); color: var(--dim); font-family: var(--mono); font-size: .68rem;
  opacity: 0; transition: opacity .15s;
}
pre { position: relative; }
pre:hover .copy-btn { opacity: 1; }
.copy-btn.done { color: var(--teal); border-color: var(--teal); }
.empty-note { padding: 40px; text-align: center; color: var(--dim); }
html { -webkit-text-size-adjust: 100%; }
* { -webkit-tap-highlight-color: transparent; }
.ide-page { height: 100vh; height: 100dvh; display: flex; flex-direction: column; overflow: hidden; }
.ide-topbar, .statusbar { padding-left: max(14px, env(safe-area-inset-left)); padding-right: max(14px, env(safe-area-inset-right)); }
.ide-topbar { padding-top: env(safe-area-inset-top); height: calc(52px + env(safe-area-inset-top)); }
.statusbar { height: calc(28px + env(safe-area-inset-bottom)); padding-bottom: env(safe-area-inset-bottom); }
.ide-body { position: relative; }
.splitter { touch-action: none; }
.editor, .hl-pre, .gutter, .console-body { overscroll-behavior: contain; }
.drawer-toggle, .file-select, .drawer-backdrop { display: none; }
.platform-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
.platform-tab { padding: 8px 14px; border-radius: 9px; border: 1px solid var(--line); background: var(--panel); color: var(--muted); font-size: .88rem; font-weight: 600; }
.platform-tab.active { background: rgba(255,184,119,.13); border-color: var(--warm); color: var(--warm-soft); }
.platform-panel[hidden] { display: none; }
.mobile-only { display: none; }
.foot-btns { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.foot-btns .btn.small { padding: 6px 9px; font-size: .74rem; }
body.compact .ide-topbar { height: 44px; }
body.compact .tabbar { height: 30px; }
body.compact .tab { padding: 0 10px; font-size: .74rem; }
body.compact .editor, body.compact .hl-pre { padding: 8px 10px; }
body.compact .gutter { width: 38px; padding: 8px 8px 8px 0; }
body.compact .console { height: 140px; }
body.compact .console-head { padding: 5px 10px; }
body.compact .console-body { padding: 8px 10px; font-size: .76rem; }
body.compact .statusbar { height: 24px; }
body.compact .ide-topbar .btn.small { padding: 6px 8px; font-size: .74rem; }
.ide-page header { flex: none; }
.ide-topbar {
  height: 52px; display: flex; align-items: center; gap: 14px;
  padding: 0 18px; border-bottom: 1px solid var(--line); background: var(--bg-soft);
}
.ide-topbar .brand-mark { width: 26px; height: 26px; border-radius: 8px; font-size: .85rem; }
.ide-topbar .title { font-weight: 700; }
.ide-topbar .sub { color: var(--dim); font-size: .8rem; }
.ide-topbar .spacer { flex: 1; }
.ide-body { flex: 1; display: flex; min-height: 0; }
.ide-sidebar {
  width: 232px; flex: none; border-right: 1px solid var(--line);
  background: var(--bg-soft); display: flex; flex-direction: column; min-height: 0;
}
.side-head { padding: 14px 16px 8px; font-size: .72rem; letter-spacing: .12em; text-transform: uppercase; color: var(--dim); display: flex; justify-content: space-between; align-items: center; }
.icon-btn { width: 24px; height: 24px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--muted); display: grid; place-items: center; font-size: .9rem; }
.icon-btn:hover { color: var(--ink); border-color: var(--warm); }
.file-list { overflow: auto; flex: 1; padding: 4px 8px 16px; }
.file-item {
  display: flex; align-items: center; gap: 9px; width: 100%;
  padding: 7px 10px; border: 0; border-radius: 8px; background: none;
  color: var(--muted); text-align: left; font-size: .84rem; font-family: var(--mono);
}
.file-item:hover { background: rgba(255,255,255,.04); color: var(--ink); }
.file-item.active { background: rgba(255,184,119,.12); color: var(--warm-soft); }
.file-item .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--teal); opacity: .7; flex: none; }
.file-item .dirty { margin-left: auto; color: var(--warm); }
.side-foot { padding: 12px 16px; border-top: 1px solid var(--line-soft); font-size: .74rem; color: var(--dim); }
.ide-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.tabbar { display: flex; align-items: stretch; height: 38px; flex: none; background: var(--bg-soft); border-bottom: 1px solid var(--line); overflow-x: auto; }
.tab {
  display: flex; align-items: center; gap: 8px; padding: 0 14px;
  border: 0; border-right: 1px solid var(--line-soft); background: none;
  color: var(--dim); font-family: var(--mono); font-size: .8rem; white-space: nowrap;
}
.tab.active { color: var(--ink); background: var(--panel); box-shadow: inset 0 2px 0 var(--warm); }
.tab .x { opacity: .6; }
.tab .x:hover { opacity: 1; color: var(--red); }
.editor-shell { flex: 1; min-height: 0; display: flex; background: #0c1119; position: relative; }
.gutter {
  flex: none; width: 54px; padding: 14px 10px 14px 0; text-align: right;
  color: #46546a; font-family: var(--mono); font-size: var(--editor-font); line-height: var(--editor-line);
  overflow: hidden; user-select: none; background: #0a0f16; border-right: 1px solid var(--line-soft);
}
.editor-wrap { position: relative; flex: 1; min-width: 0; }
.hl-pre, .editor {
  position: absolute; inset: 0; margin: 0; padding: 14px 18px;
  font-family: var(--mono); font-size: var(--editor-font); line-height: var(--editor-line);
  white-space: pre; overflow: auto; tab-size: 4; border: 0;
}
.hl-pre { pointer-events: none; color: #cdd8e6; z-index: 1; }
.hl-pre code { font: inherit; }
.editor {
  z-index: 2; background: transparent; color: transparent; caret-color: var(--warm);
  resize: none; outline: none; overflow: auto;
}
.editor::selection { background: rgba(125,180,255,.28); color: transparent; }
.ac {
  position: absolute; z-index: 8; width: 290px; max-height: 190px; overflow: auto;
  background: var(--panel); border: 1px solid var(--line); border-radius: 10px;
  box-shadow: 0 18px 40px rgba(0,0,0,.5); padding: 5px;
}
.ac-item { display: flex; justify-content: space-between; gap: 10px; width: 100%; padding: 6px 9px; border: 0; border-radius: 6px; background: none; color: var(--muted); font-size: .8rem; text-align: left; }
.ac-item.on { background: rgba(255,184,119,.14); color: var(--ink); }
.ac-label { font-family: var(--mono); color: var(--warm-soft); }
.ac-detail { color: var(--dim); font-size: .72rem; }
.splitter { height: 6px; flex: none; background: var(--bg-soft); border-top: 1px solid var(--line); cursor: row-resize; }
.splitter:hover { background: rgba(255,184,119,.15); }
.console { height: 190px; flex: none; display: flex; flex-direction: column; background: var(--bg-soft); border-top: 1px solid var(--line); }
.console-head { display: flex; align-items: center; gap: 10px; padding: 8px 14px; border-bottom: 1px solid var(--line-soft); font-size: .74rem; letter-spacing: .1em; text-transform: uppercase; color: var(--dim); }
.console-head .spacer { flex: 1; }
.console-body { flex: 1; overflow: auto; padding: 12px 16px; font-family: var(--mono); font-size: .82rem; line-height: 1.6; color: #bcd0e2; white-space: pre-wrap; }
.console-body .err { color: var(--red); }
.console-body .info { color: var(--dim); }
.console-body .ok { color: var(--teal); }
.statusbar { height: 28px; flex: none; display: flex; align-items: center; gap: 18px; padding: 0 14px; background: var(--panel); border-top: 1px solid var(--line); font-size: .72rem; color: var(--dim); font-family: var(--mono); }
.statusbar .spacer { flex: 1; }
.statusbar .ok { color: var(--teal); }
.statusbar .err { color: var(--red); }
@media (max-width: 900px) {
  .hero { grid-template-columns: 1fr; gap: 36px; padding-top: 54px; }
  .feature-grid, .card-grid, .example-grid, .module-grid, .split { grid-template-columns: 1fr; }
  .stats { grid-template-columns: repeat(2, 1fr); }
  .ide-sidebar { display: none; position: absolute; top: 0; bottom: 0; left: 0; z-index: 30; width: min(82vw, 290px); box-shadow: 18px 0 50px rgba(0,0,0,.5); }
  body.drawer-open .ide-sidebar { display: flex; }
  body.drawer-open .drawer-backdrop { display: block; position: absolute; inset: 0; z-index: 25; background: rgba(0,0,0,.55); }
  .drawer-toggle, .file-select { display: inline-flex; }
  .ide-topbar .sub, .ide-topbar .brand .title { display: none; }
  .ide-topbar { gap: 8px; padding-left: 10px; padding-right: 10px; }
  .ide-topbar .btn.small { padding: 8px 10px; }
  .file-select { max-width: 30vw; }
  .shortcuts { display: none; }
  :root { --editor-font: 14px; --editor-line: 21px; }
  .editor, .hl-pre { padding: 10px 12px; }
  .gutter { width: 42px; padding: 10px 8px 10px 0; }
  .hide-mobile { display: none !important; }
  .mobile-only { display: flex; }
  .ide-topbar { height: 46px; padding-top: 0; }
  .console { height: 150px; }
  .tabbar { height: 34px; }
  .statusbar { height: 26px; gap: 10px; font-size: .68rem; }
  .ac { width: min(290px, 84vw); }
}
@media (max-width: 620px) {
  .wrap, .header-inner { width: calc(100% - 32px); }
  .nav { order: 3; width: 100%; }
  .header-inner { flex-wrap: wrap; padding: 10px 0; }
  .timeline li { grid-template-columns: 1fr; gap: 6px; }
  .ide-topbar .btn.small { padding: 8px 8px; font-size: .78rem; }
}
@media (pointer: coarse) {
  .copy-btn { opacity: 1; }
  .icon-btn, .tab .x { min-width: 30px; min-height: 30px; }
  .shortcuts { display: none; }
  .btn.small { padding: 9px 12px; }
}
`;
  const el = document.createElement('style');
  el.id = 'solidify-theme';
  el.textContent = css;
  (document.head || document.documentElement).appendChild(el);
})();
