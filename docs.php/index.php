<?php
header('Content-Type: text/html; charset=utf-8');
function e($s) { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }

$sections = [];

$sections[] = [
  'id' => 'start',
  'title' => 'Hello, Solidify',
  'body' => <<<'HTML'
<p>Solidify is a small systems language for people who like to know what their code is doing. There is no garbage collector sneaking around, no hidden allocations, and no implicit conversions. What you write is what the machine does.</p>
<p>The compiler in the main repository is written in Solidity and runs in the EVM. It emits a real 64-bit Mach-O executable for macOS x86-64. The playground on this site runs the same language through a bytecode VM and a JIT backend, so you can try everything without installing anything.</p>
<p>Here is the smallest program that says hello:</p>
HTML,
  'code' => <<<'CODE'
export func main() -> int {
    $write(1, "Hello, world!\n", 14);
    return 0;
}
CODE,
  'note' => 'The tiny _start stub calls main and exits with whatever main returns. In the browser, exit 0 means everything went well.'
];

$sections[] = [
  'id' => 'lexical',
  'title' => 'Words, numbers, and text',
  'body' => <<<'HTML'
<p>Source is UTF-8. Identifiers start with a letter, underscore, or dollar sign and continue with letters, digits, and underscores. Names beginning with <code>$</code> are intrinsics — raw operations the bootstrap exposes directly.</p>
<p>Integers are decimal by default, with <code>0x</code>, <code>0b</code>, and <code>0o</code> prefixes for hex, binary, and octal. Underscores are allowed inside numbers and ignored. Floating literals use a dot or exponent. Arithmetic on integers is 64-bit and checked unless you ask for wrapping.</p>
<p>Strings are double-quoted byte strings terminated by a NUL byte in memory. Escapes include <code>\n</code>, <code>\t</code>, <code>\r</code>, <code>\0</code>, and backslash/quote. Character literals are single-quoted.</p>
<p>Comments are <code>#</code> to the end of the line, or block comments <code>/* ... */</code> which may nest.</p>
HTML,
  'code' => <<<'CODE'
let hex = 0x2a;
let big = 1_000_000;
let flag = 0b1010;
let text = "solid\nify";
let letter = 'S';
CODE
];

$sections[] = [
  'id' => 'values',
  'title' => 'Values are one word',
  'body' => <<<'HTML'
<p>Every scalar, struct field, array element, and enum payload is one 8-byte word. That single rule makes layouts predictable and the ABI small enough to memorize.</p>
<p>Built-in scalar types are <code>int</code>, <code>uint</code>, the fixed-width integers <code>u8</code> through <code>u64</code> and <code>i8</code> through <code>i64</code>, <code>usize</code>, <code>f32</code>, <code>f64</code>, <code>bool</code>, <code>byte</code>, and <code>str</code>. Arrays and slices use <code>[]T</code>.</p>
<p><code>let</code> is immutable. <code>let mut</code> can be reassigned. There is no inference beyond the expression on the right; you write the type where it matters and let simple bindings stay simple.</p>
HTML,
  'code' => <<<'CODE'
let answer = 42;
let mut count = 0;
count += 1;

type Pair = { a: int, b: int };
let p = Pair { a: 20, b: 22 };
CODE
];

$sections[] = [
  'id' => 'records',
  'title' => 'Structs, enums, and classes',
  'body' => <<<'HTML'
<p>A <code>type</code> declaration with braces is a data-only record. An enum is a tagged record: each variant may carry one payload word. A class is a record with methods, but method calls are still static — the compiler turns them into <code>Owner.method</code> symbols.</p>
<p>Interfaces describe a method set. An <code>impl</code> block supplies the bodies. There are no vtables and no runtime dispatch tables, so a call goes directly to a named function.</p>
HTML,
  'code' => <<<'CODE'
type Point = { x: int, y: int };

type Token = enum {
    Eof,
    Number(value: int),
};

interface Shape {
    area(self) -> int;
}

impl Shape for Point {
    func area(self: *Point) -> int {
        return self.x * self.y;
    }
}
CODE
];

$sections[] = [
  'id' => 'functions',
  'title' => 'Functions and calls',
  'body' => <<<'HTML'
<p>Functions are declared with <code>func name(params) -&gt; type { ... }</code>. The <code>export</code> keyword marks a public entry point today; visibility is documentation rather than enforcement. <code>self</code> is an ordinary first parameter, so methods are just functions with a conventional name.</p>
<p>Arguments are pushed right-to-left and the caller drops them. Return values live in <code>rax</code> on the native backend. Recursion and mutual recursion both work. Generic type parameters are erased: one implementation operates on words, so <code>Pair[int]</code> and <code>Pair[T]</code> share a layout.</p>
HTML,
  'code' => <<<'CODE'
export func fib(n: int) -> int {
    if n < 2 { return n; }
    return fib(n - 1) + fib(n - 2);
}

func pick[T](a: T, b: T) -> T {
    return b;
}
CODE
];

$sections[] = [
  'id' => 'flow',
  'title' => 'Control flow',
  'body' => <<<'HTML'
<p><code>if</code> and <code>else</code> work as you expect. The stepped <code>while</code> form puts the update at the end of the body using a colon: <code>while cond : (i += 1) { }</code>. <code>do ... while</code> tests after running the body once. <code>loop</code> runs until a <code>break</code>.</p>
<p>Ranges are half-open: <code>0..10</code> yields 0 through 9. A plain <code>for v in xs</code> gives elements; <code>for i, v in xs</code> gives both index and value. Over a range, both names bind to the current value. <code>break</code> and <code>continue</code> run the cleanups of the scopes they leave.</p>
HTML,
  'code' => <<<'CODE'
let mut i = 0;
while i < 10 : (i += 1) {
    if i == 3 { continue; }
    if i == 8 { break; }
}

for v in [10, 20, 30] { print_int(v); }
for idx, value in xs { print_int(idx + value); }
do { i += 1; } while i < 42;
CODE
];

$sections[] = [
  'id' => 'match',
  'title' => 'Match',
  'body' => <<<'HTML'
<p><code>match</code> evaluates its subject once. Enum arms can bind the first payload word. Integer and boolean arms compare the subject directly. One <code>otherwise</code> arm catches everything left over.</p>
<p>A payload binding is a normal local inside that arm. Patterns are simple on purpose: there are no range patterns yet.</p>
HTML,
  'code' => <<<'CODE'
match tok {
    Eof => { return 0; },
    Number(n) => { return n; },
    otherwise => { return -1; },
}

match code {
    0 => { label = 10; },
    1 => { label = 20; },
    otherwise => { label = -1; },
}
CODE
];

$sections[] = [
  'id' => 'arithmetic',
  'title' => 'Arithmetic and casts',
  'body' => <<<'HTML'
<p><code>+</code>, <code>-</code>, <code>*</code>, <code>/</code>, and <code>%</code> trap on overflow or division by zero. Nothing wraps silently. When you actually want wrapping, use the intrinsics <code>$add_wrap</code>, <code>$sub_wrap</code>, and <code>$mul_wrap</code>.</p>
<p><code>as</code> is explicit and never checks range: it masks or sign-extends to the target width. Bit operations <code>&amp;</code>, <code>|</code>, <code>^</code>, <code>~</code>, <code>&lt;&lt;</code>, and <code>&gt;&gt;</code> work on words. <code>and</code>, <code>or</code>, and <code>not</code> are the boolean operators and short-circuit where possible.</p>
HTML,
  'code' => <<<'CODE'
let sum = a + b;
let wrapped = $add_wrap(a, b);
let small = 300 as u8;
let bits = flags & 0x0f;
let shifted = value << 3;
CODE
];

$sections[] = [
  'id' => 'errors',
  'title' => 'Errors are values',
  'body' => <<<'HTML'
<p>There are no exceptions. An error set declares named codes. <code>raise</code> puts a code in the global <code>__err</code> word; every call site checks it. <code>rescue</code> clears the word and binds the code under a name you choose.</p>
<p>Error unions are written <code>T !! ErrorSet</code>. The error word is checked after calls, and cleanup runs before control reaches the handler.</p>
HTML,
  'code' => <<<'CODE'
errors ParseError = {
    Empty,
    BadDigit,
};

func first(s: []const byte) -> int !! ParseError {
    if s.len == 0 { raise error.Empty; }
    return s[0];
}

let v = first(data) rescue |e| {
    return 1;
};
CODE
];

$sections[] = [
  'id' => 'cleanup',
  'title' => 'Cleanup you choose',
  'body' => <<<'HTML'
<p><code>after</code> runs on every exit from a scope. <code>after_err</code> runs only on an error path. Both run in reverse declaration order, so the most recently registered cleanup happens first.</p>
<p>There is no destructor pass and no hidden unwind. If you want a resource closed, you say so at the point where you acquire it.</p>
HTML,
  'code' => <<<'CODE'
let buffer = $alloc(1024);
after free(buffer);
after_err log_failure();

let file = $open("data.bin", 0, 0);
after $close(file);
CODE
];

$sections[] = [
  'id' => 'slices',
  'title' => 'Arrays and shared views',
  'body' => <<<'HTML'
<p>An array is stored as <code>[len, elem0, ...]</code>. A slice view is <code>[~len, root, start]</code>. Taking <code>xs[1..3]</code> makes a window onto the original storage; nested views flatten and writes reach the root array.</p>
<p><code>$push</code> returns a new array with one more word and leaves the old one alone. <code>.len</code> reads the length. Strings are raw bytes, so indexing one yields a byte.</p>
HTML,
  'code' => <<<'CODE'
let xs = [10, 20, 30, 40];
let view = xs[1..3];
view[1] = 99;
let grown = $push(xs, 50);
CODE
];

$sections[] = [
  'id' => 'statics',
  'title' => 'Globals and modules',
  'body' => <<<'HTML'
<p>A top-level <code>static</code> is a global slot initialized once before <code>main</code>. Initializers should be constants, strings, or calls that do not allocate, because they run before the allocator exists.</p>
<p>One file is one module. <code>use "std/io";</code> pulls in a module; the build driver expands imports before compilation and includes each file once. Import cycles fail with a readable chain. Custom files can be added in the IDE under <em>My modules</em> and imported as <code>use "std/yourname"</code>.</p>
HTML,
  'code' => <<<'CODE'
static start: int = 40;
static label: []const byte = "answer";

use "std/io";
use "std/math";
use "std/custom1";
CODE
];

$sections[] = [
  'id' => 'macros',
  'title' => 'Macros and code as data',
  'body' => <<<'HTML'
<p>A macro is a template of syntax tree nodes. <code>quote</code> introduces the template and <code>unquote</code> marks holes filled from the call arguments. Names introduced inside the template are renamed so they cannot capture names at the call site. Macros expand after parsing and before layout.</p>
HTML,
  'code' => <<<'CODE'
macro unless(cond, body) => quote {
    if not (unquote(cond)) { unquote(body); }
};

export func main() -> int {
    let mut n = 0;
    unless(n == 1, { n += 1; });
    return n;
}
CODE
];

$sections[] = [
  'id' => 'std',
  'title' => 'The standard library',
  'body' => <<<'HTML'
<p>The standard library is ordinary Solidify source compiled by the same backend. There is no wrapper around a foreign runtime.</p>
<table>
<thead><tr><th>Module</th><th>What it gives you</th></tr></thead>
<tbody>
<tr><td><code>std/io</code></td><td><code>print</code>, <code>println</code>, <code>print_int</code>, <code>eprint</code>, file read/write</td></tr>
<tr><td><code>std/str</code></td><td><code>str_len</code>, <code>str_eq</code>, <code>starts_with</code>, <code>parse_int</code></td></tr>
<tr><td><code>std/math</code></td><td><code>abs</code>, <code>min</code>, <code>max</code>, <code>clamp</code>, <code>gcd</code>, <code>pow</code>, <code>is_prime</code></td></tr>
<tr><td><code>std/sort</code></td><td><code>sort</code>, <code>sum</code></td></tr>
<tr><td><code>std/mem</code></td><td><code>mem_zero</code>, <code>mem_copy</code>, <code>words_copy</code></td></tr>
<tr><td><code>std/assert</code></td><td><code>assert_eq</code>, the <code>require</code> macro</td></tr>
<tr><td><code>std/buf</code></td><td>a growable byte buffer</td></tr>
</tbody>
</table>
HTML
];

$sections[] = [
  'id' => 'intrinsics',
  'title' => 'Intrinsics',
  'body' => <<<'HTML'
<p>Intrinsics start with <code>$</code> and expose raw operations. The standard library wraps many of them in ordinary functions, so you rarely need them directly.</p>
<table>
<thead><tr><th>Intrinsic</th><th>Effect</th></tr></thead>
<tbody>
<tr><td><code>$alloc(n)</code></td><td>bump-allocate n bytes</td></tr>
<tr><td><code>$push(a, v)</code></td><td>copy an array with one more word</td></tr>
<tr><td><code>$len(a)</code></td><td>array or view length</td></tr>
<tr><td><code>$peek8/$poke8</code></td><td>read or write a byte</td></tr>
<tr><td><code>$peek32/$poke32</code></td><td>read or write a little-endian 32-bit word</td></tr>
<tr><td><code>$peek64/$poke64</code></td><td>read or write a full 64-bit word</td></tr>
<tr><td><code>$copy(dst, src, n)</code></td><td>byte copy</td></tr>
<tr><td><code>$read/$write</code></td><td>read(2) and write(2)</td></tr>
<tr><td><code>$print/$println</code></td><td>NUL-terminated output</td></tr>
<tr><td><code>$open/$close</code></td><td>open(2) and close(2)</td></tr>
<tr><td><code>$exit(status)</code></td><td>exit(2)</td></tr>
<tr><td><code>$add_wrap/$sub_wrap/$mul_wrap</code></td><td>explicit wrapping arithmetic</td></tr>
</tbody>
</table>
HTML
];

$sections[] = [
  'id' => 'memory',
  'title' => 'Memory and ABI',
  'body' => <<<'HTML'
<p>The runtime is a bump allocator over anonymous <code>mmap</code>. There is no collector, no destructor pass, and no libc. Scalars occupy one word; arrays carry a length word followed by elements; views carry a negative length marker, a root pointer, and a start offset; enums carry a tag followed by payload words; strings are raw bytes.</p>
<p>The native linker writes a 64-bit Mach-O with six load commands, one <code>__TEXT</code> segment, and two sections. <code>LC_MAIN</code> points at a short <code>_start</code> stub that calls <code>main</code> and exits with its return value. Calls are RIP-relative fixups and data references are tagged.</p>
HTML,
  'code' => <<<'CODE'
_start:
  xor ebp, ebp
  call main
  mov edi, eax
  mov eax, 0x2000001
  syscall
CODE
];

$sections[] = [
  'id' => 'browser',
  'title' => 'Running in the browser',
  'body' => <<<'HTML'
<p>The playground lexes and parses the same language, expands the same macros, and compiles to a binary bytecode image. The built-in stack VM executes that image with call frames, a value stack, and a step limit so a runaway loop cannot lock up your tab.</p>
<p>You can cycle between three modes: the tree-walking interpreter, the bytecode VM, and a turbo JIT backend that compiles to JavaScript functions for the browser's JIT. The <strong>Compile</strong> button shows the actual bytecode bytes; <strong>Bytecode</strong> toggles the hex view. User modules live under <em>My modules</em> and are imported with <code>use "std/name"</code>.</p>
<p>File and socket intrinsics are not available in the browser, and there is a step limit. Traps for overflow, bad indexes, and division by zero stop the run with a message just like a native build.</p>
HTML
];

$sections[] = [
  'id' => 'turboqs',
  'title' => 'turboQS and quantum intrinsics',
  'body' => <<<'HTML'
<p>turboQS is a separate compiler in the organization. Its C version contains a lexer, parser, linear SSA-style IR, x86-64 machine-code emitter, and writers for macOS Mach-O (<code>.out</code>) and Windows PE32+ (<code>.exe</code>). Its JavaScript version uses the turbo backend and adds quantum intrinsics backed by a state-vector simulator.</p>
<p>The simulator keeps 2^n amplitudes and applies gates in place. Measurement samples from the squared amplitude, collapses the state, and normalizes it. Bell pairs always measure to correlated results.</p>
HTML,
  'code' => <<<'CODE'
export func main() -> int {
    let q = $qalloc(2);
    $h(q);
    $cnot(q, q + 1);
    let a = $measure(q);
    let b = $measure(q + 1);
    return a + b * 2;
}
CODE,
  'note' => '$qalloc, $h, $x, $y, $z, $cnot, $measure, $reset, and $qstate are available in the turboQS JavaScript compiler.'
];

$sections[] = [
  'id' => 'edges',
  'title' => 'Honest edges',
  'body' => <<<'HTML'
<p>Solidify is still experimental. Floats lower to SSE but have no formatting in the standard library yet. Optionals use zero as none, so <code>Some(0)</code> is not representable. Generics are erased, so there is no specialization per type. Imports are textual includes, and <code>any Interface</code> parses but dispatch is static today. There are no nested functions, captures, or stateful function values.</p>
<p>The native backend targets macOS x86-64. The browser tools run anywhere and are the easiest way to explore the language without a toolchain.</p>
HTML
];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Documentation — Solidify</title>
  <meta name="description" content="A human-friendly guide to every part of the Solidify language, its bytecode VM, and the turboQS compiler.">
  <meta name="theme-color" content="#0e131b">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%23ffb877'/><text x='32' y='46' font-family='sans-serif' font-size='42' font-weight='bold' text-anchor='middle' fill='%232a1808'>S</text></svg>">
  <script src="../theme.js"></script>
  <script src="../highlight.js" defer></script>
  <script src="../site.js" defer></script>
  <style>
  .docs-layout { display: grid; grid-template-columns: 230px 1fr; gap: 48px; align-items: start; padding: 46px 0 80px; }
  .docs-toc { position: sticky; top: 88px; max-height: calc(100vh - 110px); overflow: auto; border-right: 1px solid var(--line-soft); padding-right: 18px; }
  .docs-toc strong { display: block; font-size: .74rem; letter-spacing: .12em; text-transform: uppercase; color: var(--dim); margin-bottom: 12px; }
  .docs-toc a { display: block; padding: 6px 10px; border-radius: 8px; color: var(--muted); font-size: .86rem; }
  .docs-toc a:hover { color: var(--ink); background: rgba(255,255,255,.04); }
  .docs-toc a.active { color: var(--warm-soft); background: rgba(255,184,119,.1); }
  .doc-section { padding: 0 0 46px; margin-bottom: 46px; border-bottom: 1px solid var(--line-soft); }
  .doc-section:last-child { border-bottom: 0; }
  .doc-section h2 { font-size: 1.9rem; }
  .doc-section .num { font-family: var(--mono); color: var(--warm); font-size: .78rem; letter-spacing: .12em; }
  .doc-section pre { background: #0c1119; border: 1px solid var(--line-soft); border-radius: 12px; padding: 18px; overflow: auto; font-size: .84rem; line-height: 1.7; margin-top: 18px; }
  .doc-section table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: .88rem; }
  .doc-section th, .doc-section td { padding: 10px 12px; border-bottom: 1px solid var(--line-soft); text-align: left; }
  .doc-section th { color: var(--dim); text-transform: uppercase; font-size: .72rem; letter-spacing: .08em; }
  .doc-note { margin-top: 16px; padding: 14px 16px; border-radius: 10px; background: rgba(125,180,255,.07); border: 1px solid rgba(125,180,255,.18); color: var(--muted); font-size: .88rem; }
  @media (max-width: 900px) { .docs-layout { grid-template-columns: 1fr; gap: 24px; } .docs-toc { position: static; max-height: none; border-right: 0; border-bottom: 1px solid var(--line-soft); padding-bottom: 18px; } }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="../index.html"><span class="brand-mark">S</span><span>Solidify</span></a>
      <nav class="nav" aria-label="Main">
        <a href="../index.html">Home</a>
        <a href="../language.html">Language</a>
        <a href="../examples.html">Examples</a>
        <a href="../playground.html">Playground</a>
        <a href="../docs.php">Docs</a>
        <a href="../internals.html">Internals</a>
        <a href="../roadmap.html">Roadmap</a>
      </nav>
      <div class="header-actions"><a class="gh-link" href="https://github.com/solidify-lang/solidify">Source</a></div>
    </div>
  </header>

  <main class="wrap">
    <div class="section-head page-head">
      <p class="eyebrow">Documentation</p>
      <h1>Everything about<br><span class="grad">the language.</span></h1>
      <p class="lede">A plain-language tour of Solidify: the words, the values, the control flow, the error model, the memory layout, the bytecode VM in your browser, and the turboQS compiler. Read it top to bottom or jump to whatever you need.</p>
      <div class="actions"><a class="btn primary" href="../playground.html">Open the playground</a><a class="btn" href="https://github.com/solidify-lang/turboqs">turboQS source</a></div>
    </div>

    <div class="docs-layout">
      <aside class="docs-toc">
        <strong>On this page</strong>
        <?php foreach ($sections as $i => $s): ?>
        <a href="#<?= e($s['id']) ?>" data-toc="<?= e($s['id']) ?>"><?= $i + 1 ?>. <?= e($s['title']) ?></a>
        <?php endforeach; ?>
      </aside>
      <div>
        <?php foreach ($sections as $i => $s): ?>
        <section class="doc-section" id="<?= e($s['id']) ?>">
          <span class="num"><?= str_pad((string)($i + 1), 2, '0', STR_PAD_LEFT) ?></span>
          <h2><?= e($s['title']) ?></h2>
          <?= $s['body'] ?>
          <?php if (!empty($s['code'])): ?>
          <pre><code data-lang="solidify"><?= e($s['code']) ?></code></pre>
          <?php endif; ?>
          <?php if (!empty($s['note'])): ?><div class="doc-note"><?= $s['note'] ?></div><?php endif; ?>
        </section>
        <?php endforeach; ?>
      </div>
    </div>
  </main>

  <footer class="site-footer">
    <div class="wrap footer-inner">
      <span>Solidify — made for people who like to know exactly what their code does.</span>
      <span><a href="../language.html">Short guide</a> · <a href="../docs.php">Full docs</a></span>
    </div>
  </footer>
  <script>
  (function(){
    var links = document.querySelectorAll('[data-toc]');
    var sections = document.querySelectorAll('.doc-section');
    function update(){
      var active = '';
      sections.forEach(function(s){ if (s.getBoundingClientRect().top < 160) active = s.id; });
      links.forEach(function(a){ a.classList.toggle('active', a.getAttribute('data-toc') === active); });
    }
    window.addEventListener('scroll', update);
    update();
  })();
  </script>
</body>
</html>
