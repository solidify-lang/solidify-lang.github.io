/* Solidify playground: interpreter, editor, autocomplete. */
(() => {
'use strict';

/* ---- lexer ---- */

const SYMS = ['...', '<<=', '>>=', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>',
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '..', '->', '=>', '!!', '?:'];

class ParseError extends Error {
  constructor(msg, line, col) {
    super(`line ${line}:${col}: ${msg}`);
    this.line = line;
    this.col = col;
  }
}

function lex(src) {
  const toks = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const adv = (n) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === '\n') { line++; col = 1; } else { col++; }
      i++;
    }
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { adv(1); continue; }
    if (ch === '#') {
      while (i < src.length && src[i] !== '\n') adv(1);
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      let depth = 1;
      adv(2);
      while (i < src.length && depth > 0) {
        if (src[i] === '/' && src[i + 1] === '*') { depth++; adv(2); }
        else if (src[i] === '*' && src[i + 1] === '/') { depth--; adv(2); }
        else adv(1);
      }
      continue;
    }
    const sl = line;
    const sc = col;
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      const text = src.slice(i, j);
      adv(j - i);
      toks.push({ t: 'id', v: text, line: sl, col: sc });
      continue;
    }
    if (ch === '$' && /[A-Za-z_]/.test(src[i + 1] || '')) {
      let j = i + 1;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      const text = src.slice(i, j);
      adv(j - i);
      toks.push({ t: 'id', v: text, line: sl, col: sc });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      let isFloat = false;
      if (src[j] === '0' && 'xXbBoO'.includes(src[j + 1] || '')) {
        j += 2;
        while (j < src.length && /[0-9a-fA-F_]/.test(src[j])) j++;
      } else {
        while (j < src.length && /[0-9_]/.test(src[j])) j++;
        if (src[j] === '.' && /[0-9]/.test(src[j + 1] || '')) {
          isFloat = true;
          j++;
          while (j < src.length && /[0-9_]/.test(src[j])) j++;
          if (src[j] === 'e' || src[j] === 'E') {
            let k = j + 1;
            if (src[k] === '+' || src[k] === '-') k++;
            if (/[0-9]/.test(src[k] || '')) {
              j = k;
              while (j < src.length && /[0-9]/.test(src[j])) j++;
            }
          }
        }
      }
      const text = src.slice(i, j);
      adv(j - i);
      if (isFloat) toks.push({ t: 'flt', v: text, num: Number(text.replace(/_/g, '')), line: sl, col: sc });
      else toks.push({ t: 'num', v: text, num: parseIntLiteral(text), line: sl, col: sc });
      continue;
    }
    if (ch === "'") {
      let j = i + 1;
      let val = 0;
      if (src[j] === '\\') {
        const e = src[j + 1];
        val = { n: 10, t: 9, r: 13, 0: 0, '\\': 92, "'": 39, '"': 34 }[e] ?? e.codePointAt(0);
        j += 2;
      } else {
        val = src.codePointAt(j);
        j += (val > 0xFFFF ? 2 : 1);
      }
      if (src[j] === "'") j++;
      adv(j - i);
      toks.push({ t: 'num', v: `'`, num: BigInt(val), line: sl, col: sc });
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      const bytes = [];
      while (j < src.length && src[j] !== '"') {
        let c = src[j];
        if (c === '\\') {
          const e = src[j + 1];
          const map = { n: 10, t: 9, r: 13, 0: 0, '\\': 92, '"': 34, "'": 39 };
          if (e in map) { bytes.push(map[e]); j += 2; continue; }
          c = e;
          j += 2;
        } else {
          j++;
        }
        const cp = c.codePointAt(0);
        if (cp < 128) bytes.push(cp);
        else for (const b of new TextEncoder().encode(c)) bytes.push(b);
      }
      if (src[j] === '"') j++;
      adv(j - i);
      toks.push({ t: 'str', v: '"', bytes: Uint8Array.from(bytes), line: sl, col: sc });
      continue;
    }
    let matched = null;
    for (const s of SYMS) {
      if (src.startsWith(s, i)) { matched = s; break; }
    }
    if (matched) {
      adv(matched.length);
      toks.push({ t: 'sym', v: matched, line: sl, col: sc });
      continue;
    }
    adv(1);
    toks.push({ t: 'sym', v: ch, line: sl, col: sc });
  }
  toks.push({ t: 'eof', v: '', line, col });
  return toks;
}

function parseIntLiteral(text) {
  let s = text.replace(/_/g, '');
  let base = 10;
  if (s.length > 2 && s[0] === '0') {
    const c = s[1];
    if (c === 'x' || c === 'X') { base = 16; s = s.slice(2); }
    else if (c === 'b' || c === 'B') { base = 2; s = s.slice(2); }
    else if (c === 'o' || c === 'O') { base = 8; s = s.slice(2); }
  }
  let acc = 0n;
  const B = BigInt(base);
  for (const ch of s) {
    const d = parseInt(ch, 36);
    if (Number.isNaN(d) || d >= base) break;
    if (acc <= 4611686018427387904n) acc = acc * B + BigInt(d);
  }
  return acc;
}

/* ---- parser ---- */

function node(k, text, tok) {
  return { k, text: text || '', a: null, b: null, c: null, kids: [], line: tok ? tok.line : 1, col: tok ? tok.col : 1 };
}

const PREC = { '..': 1, '||': 2, 'or': 2, '&&': 3, 'and': 3, '==': 4, '!=': 4,
  '<': 5, '<=': 5, '>': 5, '>=': 5, '|': 6, '^': 7, '&': 8, '<<': 9, '>>': 9,
  '+': 10, '-': 10, '*': 11, '/': 11, '%': 11, 'as': 12 };

class Parser {
  constructor(toks) {
    this.toks = toks;
    this.pos = 0;
    this.depth = 0;
    this.noStruct = false;
  }
  cur() { return this.toks[Math.min(this.pos, this.toks.length - 1)]; }
  peek(k) { return this.toks[Math.min(this.pos + k, this.toks.length - 1)]; }
  at(v) { const t = this.cur(); return (t.t === 'id' || t.t === 'sym') && t.v === v; }
  eat(v) { if (this.at(v)) { this.pos++; return true; } return false; }
  fail(msg, tok) {
    const t = tok || this.cur();
    throw new ParseError(msg, t.line, t.col);
  }
  expect(v) {
    if (!this.eat(v)) this.fail(`expected '${v}', found '${this.cur().v || 'end of input'}'`);
    return this.toks[this.pos - 1];
  }
  expectId(what) {
    const t = this.cur();
    if (t.t !== 'id') this.fail(`expected ${what || 'a name'}`);
    this.pos++;
    return t;
  }

  parseProgram() {
    const prog = node('Program', '', this.cur());
    while (this.cur().t !== 'eof') {
      const d = this.declaration();
      if (d) prog.kids.push(d);
      else if (this.cur().t !== 'eof') {
        this.fail(`unexpected '${this.cur().v}'`);
        this.pos++;
      }
    }
    return prog;
  }

  declaration() {
    this.eat('export');
    this.eat('extern');
    if (this.eat('use')) {
      const t = this.cur();
      if (t.t !== 'str') this.fail('expected a module path');
      this.pos++;
      this.expect(';');
      const n = node('Use', new TextDecoder().decode(t.bytes), t);
      return n;
    }
    if (this.eat('errors')) return this.errorsDecl();
    if (this.eat('type')) return this.typeDecl();
    if (this.eat('class')) return this.classDecl();
    if (this.eat('macro')) return this.macroDecl();
    if (this.eat('interface')) return this.interfaceDecl();
    if (this.eat('impl')) return this.implDecl();
    if (this.eat('static')) return this.staticDecl(true);
    if (this.at('func')) return this.funcDecl();
    return null;
  }

  errorsDecl() {
    const name = this.expectId('an error-set name');
    const id = node('Errors', name.v, name);
    this.expect('=');
    this.expect('{');
    while (!this.at('}') && this.cur().t !== 'eof') {
      const e = this.expectId('an error name');
      id.kids.push(node('Name', e.v, e));
      if (!this.eat(',')) break;
    }
    this.expect('}');
    this.expect(';');
    return id;
  }

  typeDecl() {
    const name = this.expectId('a type name');
    const id = node('TypeDecl', name.v, name);
    if (this.at('[')) { this.skipTypeParams(); id.c = true; }
    this.expect('=');
    if (this.eat('{')) {
      const shape = node('TypeStruct', '', name);
      while (!this.at('}') && this.cur().t !== 'eof') {
        this.eat('export');
        const f = this.expectId('a field name');
        this.expect(':');
        const fn = node('Field', f.v, f);
        fn.a = this.typeExpr();
        shape.kids.push(fn);
        if (!this.eat(',')) break;
      }
      this.expect('}');
      id.a = shape;
    } else if (this.eat('enum')) {
      const shape = node('TypeEnum', '', name);
      this.expect('{');
      while (!this.at('}') && this.cur().t !== 'eof') {
        const tag = this.expectId('a variant name');
        const tn = node('Tag', tag.v, tag);
        if (this.eat('(')) {
          const f = this.expectId('a payload field');
          this.expect(':');
          const fn = node('Field', f.v, f);
          fn.a = this.typeExpr();
          tn.kids.push(fn);
          this.expect(')');
        }
        shape.kids.push(tn);
        if (!this.eat(',')) break;
      }
      this.expect('}');
      id.a = shape;
    } else {
      const rhs = this.typeExpr();
      const alias = node('TypeAlias', '', name);
      alias.a = rhs;
      id.a = alias;
    }
    this.expect(';');
    return id;
  }

  classDecl() {
    const name = this.expectId('a class name');
    const id = node('ClassDecl', name.v, name);
    this.expect('{');
    while (!this.at('}') && this.cur().t !== 'eof') {
      if (this.at('func')) { id.kids.push(this.funcDecl()); continue; }
      this.eat('export');
      const f = this.expectId("a field name or 'func'");
      this.expect(':');
      const fn = node('Field', f.v, f);
      fn.a = this.typeExpr();
      id.kids.push(fn);
      if (!this.eat(';')) this.expect(',');
    }
    this.expect('}');
    this.eat(';');
    return id;
  }

  interfaceDecl() {
    const name = this.expectId('an interface name');
    const id = node('InterfaceDecl', name.v, name);
    this.expect('{');
    while (!this.at('}') && this.cur().t !== 'eof') {
      const m = this.expectId('a method name');
      const sig = node('Signature', m.v, m);
      sig.kids = this.params();
      if (this.eat('->')) sig.a = this.typeExpr();
      id.kids.push(sig);
      this.eat(';');
    }
    this.expect('}');
    return id;
  }

  implDecl() {
    const name = this.expectId('an interface or type name');
    const id = node('ImplDecl', name.v, name);
    if (this.eat('for')) {
      const t = this.expectId('a target type');
      id.a = node('TypeName', t.v, t);
    }
    this.expect('{');
    while (!this.at('}') && this.cur().t !== 'eof') {
      if (this.at('func')) id.kids.push(this.funcDecl());
      else this.fail("expected 'func'");
    }
    this.expect('}');
    return id;
  }

  skipTypeParams() {
    this.expect('[');
    while (!this.at(']') && this.cur().t !== 'eof') {
      this.expectId('a type parameter');
      if (!this.eat(',')) break;
    }
    this.expect(']');
  }

  params() {
    const out = [];
    this.expect('(');
    while (!this.at(')') && this.cur().t !== 'eof') {
      this.eat('mut');
      if (this.eat('let')) this.eat('mut');
      const name = this.expectId('a parameter name');
      const pn = node('Param', name.v, name);
      if (this.eat(':')) pn.a = this.typeExpr();
      out.push(pn);
      if (!this.eat(',')) break;
    }
    this.expect(')');
    return out;
  }

  funcDecl() {
    const kw = this.expect('func');
    const name = this.expectId('a function name');
    const id = node('FuncDecl', name.v, name);
    void kw;
    if (this.at('[')) this.skipTypeParams();
    id.kids = this.params();
    if (this.eat('->')) id.a = this.typeExpr();
    if (!this.eat(';')) id.b = this.codeBlock();
    return id;
  }

  macroDecl() {
    const name = this.expectId('a macro name');
    const id = node('MacroDecl', name.v, name);
    this.expect('(');
    while (!this.at(')') && this.cur().t !== 'eof') {
      const t = this.expectId('a macro parameter');
      id.kids.push(node('Param', t.v, t));
      if (!this.eat(',')) break;
    }
    this.expect(')');
    this.expect('=>');
    this.expect('quote');
    const q = node('Quote', '', name);
    q.a = this.quoteBody(name);
    id.b = q;
    this.expect(';');
    return id;
  }

  quoteBody(origin) {
    if (this.at('{')) return this.codeBlock();
    if (this.eat('(')) {
      const e = this.expr();
      this.expect(')');
      return e;
    }
    void origin;
    return this.expr();
  }

  staticDecl(top) {
    const name = this.expectId('a global name');
    const id = node(top ? 'StaticDecl' : 'LetStmt', name.v, name);
    if (top) id.c = 2;
    if (this.eat(':')) id.a = this.typeExpr();
    this.expect('=');
    id.b = this.expr();
    this.expect(';');
    return id;
  }

  typeExpr() {
    const t = this.cur();
    let base;
    if (this.eat('*')) {
      const frozen = this.eat('const');
      const inner = this.typeExpr();
      base = node('TypePtr', frozen ? 'const' : '', t);
      base.a = inner;
    } else if (this.eat('[')) {
      if (this.eat(']')) {
        this.eat('const');
        const inner = this.typeExpr();
        base = node('TypeSlice', '', t);
        base.a = inner;
      } else {
        const size = this.expr();
        this.expect(']');
        const inner = this.typeExpr();
        base = node('TypeArray', '', t);
        base.a = inner;
        base.b = size;
      }
    } else if (this.eat('?')) {
      base = node('TypeOpt', '', t);
      base.a = this.typeExpr();
    } else if (this.eat('any')) {
      const iface = this.expectId('an interface name');
      base = node('TypeAny', iface.v, iface);
    } else if (this.eat('(')) {
      base = node('TypeTuple', '', t);
      while (!this.at(')') && this.cur().t !== 'eof') {
        base.kids.push(this.typeExpr());
        if (!this.eat(',')) break;
      }
      this.expect(')');
    } else {
      const name = this.cur();
      if (name.t !== 'id') this.fail('expected a type name');
      this.pos++;
      if (this.at('[')) {
        this.pos++;
        base = node('TypeGeneric', name.v, name);
        while (!this.at(']') && this.cur().t !== 'eof') {
          base.kids.push(this.typeExpr());
          if (!this.eat(',')) break;
        }
        this.expect(']');
      } else {
        base = node('TypeName', name.v, name);
      }
    }
    if (this.eat('!!')) {
      const id = node('TypeErr', '', t);
      id.a = base;
      if (this.cur().t === 'id') id.b = this.typeExpr();
      base = id;
    }
    return base;
  }

  codeBlock() {
    const t = this.expect('{');
    const id = node('Block', '', t);
    while (!this.at('}') && this.cur().t !== 'eof') {
      const st = this.statement();
      if (st) id.kids.push(st);
    }
    this.expect('}');
    return id;
  }

  condition() {
    const old = this.noStruct;
    this.noStruct = true;
    const e = this.expr();
    this.noStruct = old;
    return e;
  }

  statement() {
    const t = this.cur();
    if (this.eat('let') || this.eat('static')) {
      const isStatic = t.v === 'static';
      const isMut = this.eat('mut');
      const name = this.expectId('a binding name');
      const id = node('LetStmt', name.v, name);
      id.c = isStatic ? 2 : (isMut ? 1 : 0);
      if (this.eat(':')) id.a = this.typeExpr();
      this.expect('=');
      id.b = this.expr();
      this.expect(';');
      return id;
    }
    if (this.eat('return')) {
      const id = node('ReturnStmt', '', t);
      if (!this.at(';')) id.a = this.expr();
      this.expect(';');
      return id;
    }
    if (this.eat('after') || this.eat('after_err')) {
      const id = node('AfterStmt', t.v, t);
      id.a = this.expr();
      this.expect(';');
      return id;
    }
    if (this.eat('raise')) {
      const id = node('RaiseStmt', '', t);
      id.a = this.expr();
      this.expect(';');
      return id;
    }
    if (this.eat('if')) {
      const id = node('IfStmt', '', t);
      id.a = this.condition();
      id.b = this.codeBlock();
      if (this.eat('else')) id.c = this.at('if') ? this.statement() : this.codeBlock();
      return id;
    }
    if (this.eat('while')) {
      const id = node('WhileStmt', '', t);
      id.a = this.condition();
      if (this.eat(':')) {
        this.expect('(');
        id.b = this.assignment(t);
        this.expect(')');
      }
      id.c = this.codeBlock();
      return id;
    }
    if (this.eat('do')) {
      const id = node('DoStmt', '', t);
      id.a = this.codeBlock();
      this.expect('while');
      id.b = this.condition();
      this.expect(';');
      return id;
    }
    if (this.eat('for')) {
      const name = this.expectId('a loop variable');
      const id = node('ForStmt', name.v, name);
      if (this.eat(',')) {
        const v = this.expectId('a value variable');
        id.c = node('Name', v.v, v);
      }
      this.expect('in');
      id.a = this.condition();
      id.b = this.codeBlock();
      return id;
    }
    if (this.eat('loop')) {
      const id = node('LoopStmt', '', t);
      id.a = this.codeBlock();
      return id;
    }
    if (this.eat('match')) return this.matchStmt(t);
    if (this.at('break') || this.at('continue')) {
      const isBreak = this.eat('break');
      if (!isBreak) this.eat('continue');
      const id = node(isBreak ? 'BreakStmt' : 'ContinueStmt', '', t);
      if (this.cur().t === 'id' && !this.at(';')) {
        id.text = this.cur().v;
        this.pos++;
      }
      if (!this.at(';')) id.a = this.expr();
      this.expect(';');
      return id;
    }
    const s = this.assignment(t);
    this.expect(';');
    return s;
  }

  matchStmt(t) {
    const id = node('MatchStmt', '', t);
    id.a = this.condition();
    this.expect('{');
    while (!this.at('}') && this.cur().t !== 'eof') {
      const pat = this.cur();
      this.pos++;
      const arm = node('MatchArm', pat.v, pat);
      if (pat.t === 'num') {
        arm.text = '#' + pat.v;
        arm.num = pat.num;
      } else if (pat.t === 'id' && (pat.v === 'true' || pat.v === 'false')) {
        arm.text = '#' + pat.v;
        arm.num = pat.v === 'true' ? 1n : 0n;
      }
      if (this.eat('(')) {
        const b = this.expectId('a pattern binding');
        arm.a = node('Name', b.v, b);
        this.expect(')');
      }
      this.expect('=>');
      arm.b = this.at('{') ? this.codeBlock() : this.expr();
      id.kids.push(arm);
      this.eat(',');
    }
    this.expect('}');
    return id;
  }

  assignment(origin) {
    const lhs = this.expr();
    const t = this.cur();
    const ops = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];
    if (t.t === 'sym' && ops.includes(t.v)) {
      this.pos++;
      const id = node('AssignStmt', t.v, origin);
      id.a = lhs;
      id.b = this.expr();
      return id;
    }
    const plain = node('ExprStmt', '', origin);
    plain.a = lhs;
    return plain;
  }

  expr() {
    if (this.depth >= 16) {
      const n = node('IntLit', '0', this.cur());
      n.num = 0n;
      this.fail('expression nested too deeply');
      return n;
    }
    this.depth++;
    const r = this.binary(1);
    this.depth--;
    return r;
  }

  opPrec() {
    const t = this.cur();
    if (t.t === 'sym' || t.t === 'id') return PREC[t.v] || 0;
    return 0;
  }

  binary(minPrec) {
    let lhs = this.unary();
    while (true) {
      const prec = this.opPrec();
      if (prec === 0 || prec < minPrec) break;
      const op = this.cur();
      this.pos++;
      const rhs = this.binary(prec + 1);
      const id = node(op.v === '&&' ? 'and' : op.v === '||' ? 'or' : 'Binary', op.v === '&&' ? 'and' : op.v === '||' ? 'or' : op.v, op);
      id.k = 'Binary';
      id.text = op.v === '&&' ? 'and' : op.v === '||' ? 'or' : op.v;
      id.a = lhs;
      id.b = rhs;
      lhs = id;
    }
    return lhs;
  }

  unary() {
    const t = this.cur();
    const map = { '-': 'Unary', 'not': 'Unary', '~': 'Unary', '*': 'Unary', '&': 'Unary', '!': 'Lift' };
    const k = map[t.v];
    if (k && (t.t === 'sym' || t.t === 'id')) {
      if (this.depth >= 16) this.fail('expression nested too deeply', t);
      this.pos++;
      this.depth++;
      const inner = this.unary();
      this.depth--;
      const id = node(k, t.v, t);
      id.a = inner;
      return id;
    }
    return this.postfix();
  }

  structLiteral(typeName, origin) {
    const lit = node('StructLit', typeName, origin);
    lit.a = node('TypeName', typeName, origin);
    this.expect('{');
    while (!this.at('}') && this.cur().t !== 'eof') {
      const f = this.expectId('a field name');
      this.expect(':');
      const fn = node('FieldInit', f.v, f);
      fn.a = this.expr();
      lit.kids.push(fn);
      if (!this.eat(',')) break;
    }
    this.expect('}');
    return lit;
  }

  postfix() {
    let e = this.primary();
    while (true) {
      if (this.at('(')) {
        const t = this.cur();
        this.pos++;
        const holder = node('Block', '', t);
        while (!this.at(')') && this.cur().t !== 'eof') {
          holder.kids.push(this.expr());
          if (!this.eat(',')) break;
        }
        this.expect(')');
        const call = node('Call', '', t);
        call.a = e;
        call.b = holder;
        e = call;
        continue;
      }
      if (this.eat('.')) {
        const f = this.expectId('a field name');
        const id = node('Member', f.v, f);
        id.a = e;
        e = id;
        continue;
      }
      if (this.eat('[')) {
        const inside = this.expr();
        this.expect(']');
        if (this.at('{') && !this.noStruct && e.k === 'Name') {
          e = this.structLiteral(e.text, this.cur());
        } else {
          const id = node('Index', '', e);
          id.a = e;
          id.b = inside;
          e = id;
        }
        continue;
      }
      if (this.eat('?')) {
        const id = node('Unwrap', '?', e);
        id.a = e;
        e = id;
        continue;
      }
      if (this.eat('?:')) {
        const id = node('Fallback', '?:', cur0(this));
        id.a = e;
        id.b = this.expr();
        e = id;
        continue;
      }
      if (this.eat('rescue')) {
        const id = node('Rescue', '', e);
        this.expect('|');
        const b = this.expectId('an error binding');
        this.expect('|');
        id.text = b.v;
        id.a = e;
        id.b = this.at('{') ? this.codeBlock() : this.expr();
        e = id;
        continue;
      }
      break;
    }
    return e;
  }

  primary() {
    const t = this.cur();
    if (t.t === 'num') {
      this.pos++;
      const n = node('IntLit', t.v, t);
      n.num = t.num;
      return n;
    }
    if (t.t === 'flt') {
      this.pos++;
      const n = node('FloatLit', t.v, t);
      n.num = t.num;
      return n;
    }
    if (t.t === 'str') {
      this.pos++;
      const n = node('StrLit', '', t);
      n.bytes = t.bytes;
      return n;
    }
    if (t.t === 'id') {
      if (t.v === 'true' || t.v === 'false') {
        this.pos++;
        return node('BoolLit', t.v, t);
      }
      if (t.v === 'none') {
        this.pos++;
        return node('NoneLit', 'none', t);
      }
      if (t.v === 'quote') {
        this.pos++;
        const q = node('Quote', '', t);
        q.a = this.quoteBody(t);
        return q;
      }
      if (t.v === 'unquote') {
        this.pos++;
        const u = node('Unquote', '', t);
        this.expect('(');
        u.a = this.expr();
        this.expect(')');
        return u;
      }
      if (t.v.startsWith('$')) {
        this.pos++;
        const callee = node('Name', t.v, t);
        const holder = node('Block', '', t);
        this.expect('(');
        while (!this.at(')') && this.cur().t !== 'eof') {
          holder.kids.push(this.expr());
          if (!this.eat(',')) break;
        }
        this.expect(')');
        const call = node('Call', '', t);
        call.a = callee;
        call.b = holder;
        return call;
      }
      this.pos++;
      if (t.v === 'error' && this.eat('.')) {
        const e = this.expectId('an error name');
        return node('Name', 'error.' + e.v, e);
      }
      if (this.at('{') && !this.noStruct) return this.structLiteral(t.v, t);
      return node('Name', t.v, t);
    }
    if (this.eat('(')) {
      const first = this.expr();
      if (!this.eat(',')) {
        this.expect(')');
        return first;
      }
      const tuple = node('ArrayLit', '', t);
      tuple.kids.push(first);
      while (!this.at(')')) {
        tuple.kids.push(this.expr());
        if (!this.eat(',')) break;
      }
      this.expect(')');
      return tuple;
    }
    if (this.eat('[')) {
      const arr = node('ArrayLit', '', t);
      while (!this.at(']') && this.cur().t !== 'eof') {
        arr.kids.push(this.expr());
        if (!this.eat(',')) break;
      }
      this.expect(']');
      return arr;
    }
    if (this.at('{')) return this.codeBlock();
    this.fail(`unexpected '${t.v || 'end of input'}' in expression`);
    this.pos++;
    return node('Name', t.v, t);
  }
}

function cur0(p) { return p.cur(); }

/* ---- macros ---- */

function expandMacros(prog) {
  const macros = new Map();
  for (const d of prog.kids) {
    if (d.k === 'MacroDecl') macros.set(d.text, { params: d.kids.map(p => p.text), body: d.b.a });
  }
  if (macros.size === 0) return prog;
  let gensym = 0;

  function clone(n) { return structuredClone(n); }

  function collectLets(n, set) {
    if (!n || typeof n !== 'object') return;
    if (n.k === 'Unquote') return;
    if (n.k === 'LetStmt') set.add(n.text);
    for (const f of ['a', 'b', 'c']) collectLets(n[f], set);
    for (const kid of n.kids || []) collectLets(kid, set);
  }

  function subst(n, args, renames) {
    if (!n || typeof n !== 'object') return n;
    if (n.k === 'Unquote') {
      const pname = n.a && n.a.text;
      if (args.has(pname)) return clone(args.get(pname));
      throw new Error(`unquote of unknown macro parameter '${pname}' (line ${n.line})`);
    }
    if ((n.k === 'LetStmt' || n.k === 'Name') && renames.has(n.text)) n.text = renames.get(n.text);
    for (const f of ['a', 'b', 'c']) if (n[f]) n[f] = subst(n[f], args, renames);
    if (n.kids) for (let i = 0; i < n.kids.length; i++) n.kids[i] = subst(n.kids[i], args, renames);
    return n;
  }

  function expand(n, depth) {
    if (!n || typeof n !== 'object') return n;
    if (n.k === 'MacroDecl' || n.k === 'Quote') return n;
    if (n.k === 'Call' && n.a && n.a.k === 'Name' && macros.has(n.a.text)) {
      if (depth > 32) throw new Error(`macro expansion too deep (line ${n.line})`);
      const m = macros.get(n.a.text);
      const argNodes = n.b ? n.b.kids : [];
      const args = new Map();
      m.params.forEach((p, i) => args.set(p, argNodes[i] || node('IntLit', '0', n)));
      const tmpl = clone(m.body);
      const lets = new Set();
      collectLets(tmpl, lets);
      const renames = new Map();
      for (const name of lets) renames.set(name, name + '$' + (++gensym));
      const inst = subst(tmpl, args, renames);
      return expand(inst, depth + 1);
    }
    for (const f of ['a', 'b', 'c']) if (n[f]) n[f] = expand(n[f], depth);
    if (n.kids) for (let i = 0; i < n.kids.length; i++) n.kids[i] = expand(n.kids[i], depth);
    return n;
  }

  prog.kids = prog.kids.map(d => expand(d, 0));
  return prog;
}

/* ---- interpreter ---- */

class Trap extends Error {}
class ReturnSig { constructor(v) { this.v = v; } }
class BreakSig {}
class ContinueSig {}
class RaiseSig { constructor(code) { this.code = code; } }
class ExitSig { constructor(code) { this.code = code; } }

const I64MIN = -(2n ** 63n);
const I64MAX = 2n ** 63n - 1n;
const wrap64 = (v) => BigInt.asIntN(64, v);

function chk(v) {
  if (v < I64MIN || v > I64MAX) throw new Trap('arithmetic overflow');
  return v;
}
function asWord(v) {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number') return BigInt(Math.trunc(v));
  throw new Trap('expected an integer value');
}
function truthy(v) {
  if (typeof v === 'bigint') return v !== 0n;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  throw new Trap('expected a boolean value');
}
function errCodeFor(name) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return BigInt((h >>> 0) % 2147483647);
}
function tyStrOf(t) {
  if (!t) return '';
  switch (t.k) {
    case 'TypeName': return t.text;
    case 'TypePtr': return '*' + tyStrOf(t.a);
    case 'TypeSlice': return '[]' + tyStrOf(t.a);
    case 'TypeArray': return '[]' + tyStrOf(t.a);
    case 'TypeOpt': return tyStrOf(t.a);
    case 'TypeErr': return tyStrOf(t.a);
    case 'TypeGeneric': return t.text;
    case 'TypeAny': return t.text;
    default: return '';
  }
}
function isFloatTy(s) { return s === 'f32' || s === 'f64'; }

const INTRINSICS = new Set(['$alloc', '$push', '$len', '$peek8', '$poke8', '$peek32', '$poke32',
  '$peek64', '$poke64', '$copy', '$read', '$write', '$open', '$close', '$exit', '$print',
  '$println', '$add_wrap', '$sub_wrap', '$mul_wrap', '$socket', '$bind', '$listen', '$accept',
  '$fcntl', '$select', '$gettimeofday']);

class Interp {
  constructor(host) {
    this.host = host;
    this.mem = new ArrayBuffer(32 * 1024 * 1024);
    this.dv = new DataView(this.mem);
    this.u8 = new Uint8Array(this.mem);
    this.bump = 65536;
    this.types = new Map();
    this.funcs = new Map();
    this.tags = new Map();
    this.statics = new Map();
    this.typeOf = new Map();
    this.stringPtrs = new Map();
    this.arrayPtrs = new Set();
    this.viewPtrs = new Set();
    this.linked = new Map();
    this.err = 0n;
    this.steps = 0;
    this.maxSteps = 4000000;
  }

  step() {
    if (++this.steps > this.maxSteps) throw new Trap('step limit exceeded (possible infinite loop)');
  }

  alloc(n) {
    n = Math.ceil(n / 16) * 16;
    if (n < 16) n = 16;
    if (this.bump + n > this.mem.byteLength) throw new Trap('out of memory');
    const p = this.bump;
    this.bump += n;
    return p;
  }

  checkOff(off, size) {
    if (!Number.isFinite(off) || off < 0 || off + size > this.mem.byteLength) {
      throw new Trap('memory fault (bad pointer)');
    }
  }
  word(off) {
    off = Number(off);
    this.checkOff(off, 8);
    return this.dv.getBigInt64(off, true);
  }
  setWord(off, v) {
    off = Number(off);
    this.checkOff(off, 8);
    this.dv.setBigInt64(off, wrap64(typeof v === 'bigint' ? v : BigInt(Math.trunc(v))), true);
  }
  byteAt(off) {
    off = Number(off);
    this.checkOff(off, 1);
    return this.u8[off];
  }
  setByte(off, v) {
    off = Number(off);
    this.checkOff(off, 1);
    this.u8[off] = Number(v) & 0xff;
  }
  word32(off) {
    off = Number(off);
    this.checkOff(off, 4);
    return this.dv.getUint32(off, true);
  }
  setWord32(off, v) {
    off = Number(off);
    this.checkOff(off, 4);
    this.dv.setUint32(off, Number(BigInt.asUintN(32, typeof v === 'bigint' ? v : BigInt(Math.trunc(v)))), true);
  }
  cstr(off) {
    off = Number(off);
    let end = off;
    while (end < this.mem.byteLength && this.u8[end] !== 0) end++;
    return new TextDecoder().decode(this.u8.subarray(off, end));
  }
  strlen(off) {
    off = Number(off);
    let end = off;
    while (end < this.mem.byteLength && this.u8[end] !== 0) end++;
    return end - off;
  }
  intern(bytes) {
    const off = this.alloc(bytes.length + 1);
    this.u8.set(bytes, off);
    this.u8[off + bytes.length] = 0;
    this.stringPtrs.set(off, bytes.length);
    return BigInt(off);
  }
  sliceOff(v) { return Number(asWord(v)); }

  /* ---- program setup ---- */

  buildProgram(prog) {
    for (const d of prog.kids) this.registerDecl(d);
    const frame = this.newFrame();
    for (const d of prog.kids) {
      if (d.k === 'StaticDecl') {
        const cell = this.statics.get(d.text);
        cell.value = d.b ? this.evalExpr(d.b, frame) : 0n;
      }
    }
  }

  registerDecl(d) {
    if (d.k === 'TypeDecl') {
      const t = { name: d.text, kind: 'struct', fields: [], tags: new Map() };
      if (d.a && d.a.k === 'TypeStruct') {
        t.fields = d.a.kids.map(f => ({ name: f.text, ty: tyStrOf(f.a) }));
      } else if (d.a && d.a.k === 'TypeEnum') {
        t.kind = 'enum';
        d.a.kids.forEach((tag, i) => {
          t.tags.set(tag.text, { id: i, arity: tag.kids.length, owner: d.text });
          this.tags.set(tag.text, { id: i, arity: tag.kids.length, owner: d.text });
        });
      } else if (d.a && d.a.k === 'TypeAlias') {
        t.kind = 'alias';
        t.target = tyStrOf(d.a.a);
      }
      this.types.set(d.text, t);
    } else if (d.k === 'ClassDecl') {
      const t = { name: d.text, kind: 'class', fields: [], tags: new Map() };
      for (const kid of d.kids) {
        if (kid.k === 'Field') t.fields.push({ name: kid.text, ty: tyStrOf(kid.a) });
        else if (kid.k === 'FuncDecl') this.funcs.set(`${d.text}.${kid.text}`, kid);
      }
      this.types.set(d.text, t);
    } else if (d.k === 'ImplDecl') {
      const owner = d.a && d.a.k === 'TypeName' ? d.a.text : d.text;
      for (const kid of d.kids) if (kid.k === 'FuncDecl') this.funcs.set(`${owner}.${kid.text}`, kid);
    } else if (d.k === 'InterfaceDecl') {
      this.types.set(d.text, { name: d.text, kind: 'interface', fields: [], tags: new Map() });
    } else if (d.k === 'Errors') {
      this.types.set(d.text, { name: d.text, kind: 'errors', fields: [], tags: new Map() });
    } else if (d.k === 'FuncDecl') {
      this.funcs.set(d.text, d);
    } else if (d.k === 'StaticDecl') {
      this.statics.set(d.text, { value: 0n });
    }
  }

  newFrame() { return { scopes: [new Map()], cleanups: [] }; }

  lookupBox(frame, name) {
    for (let i = frame.scopes.length - 1; i >= 0; i--) {
      const box = frame.scopes[i].get(name);
      if (box) return box;
    }
    return null;
  }

  runCleanups(frame, mark, isError) {
    while (frame.cleanups.length > mark) {
      const c = frame.cleanups.pop();
      if (c.errOnly && !isError) continue;
      try { this.evalExpr(c.node, frame); } catch (e) {
        if (!(e instanceof RaiseSig)) throw e;
      }
    }
  }

  invoke(fnNode, args) {
    const frame = this.newFrame();
    const params = fnNode.kids || [];
    for (let i = 0; i < params.length; i++) {
      frame.scopes[0].set(params[i].text, { v: i < args.length ? args[i] : 0n });
    }
    let result = 0n;
    try {
      if (fnNode.b) this.execStmt(fnNode.b, frame);
    } catch (e) {
      if (e instanceof ReturnSig) result = e.v;
      else if (e instanceof RaiseSig) { this.err = e.code; result = 0n; }
      else throw e;
    }
    return result;
  }

  propCheck() {
    if (this.err !== 0n) {
      const c = this.err;
      this.err = 0n;
      throw new RaiseSig(c);
    }
  }

  /* ---- statements ---- */

  execBlock(node, frame) {
    frame.scopes.push(new Map());
    const mark = frame.cleanups.length;
    try {
      for (const st of node.kids) this.execStmt(st, frame);
    } catch (e) {
      this.runCleanups(frame, mark, e instanceof RaiseSig);
      frame.scopes.pop();
      throw e;
    }
    this.runCleanups(frame, mark, false);
    frame.scopes.pop();
  }

  execBody(node, frame) {
    if (!node) return;
    if (node.k === 'Block') this.execBlock(node, frame);
    else this.evalExpr(node, frame);
  }

  execStmt(node, frame) {
    this.step();
    if (!node) return;
    switch (node.k) {
      case 'Block': this.execBlock(node, frame); return;
      case 'LetStmt': {
        const v = this.evalExpr(node.b, frame);
        if (node.c === 2) {
          if (!this.statics.has(node.text)) this.statics.set(node.text, { value: v });
        } else {
          frame.scopes[frame.scopes.length - 1].set(node.text, { v });
        }
        return;
      }
      case 'AssignStmt': this.execAssign(node, frame); return;
      case 'ReturnStmt':
        throw new ReturnSig(node.a ? this.evalExpr(node.a, frame) : 0n);
      case 'IfStmt':
        if (truthy(this.evalExpr(node.a, frame))) this.execStmt(node.b, frame);
        else if (node.c) this.execStmt(node.c, frame);
        return;
      case 'WhileStmt': {
        while (truthy(this.evalExpr(node.a, frame))) {
          try {
            this.execStmt(node.c, frame);
          } catch (e) {
            if (e instanceof BreakSig) break;
            if (!(e instanceof ContinueSig)) throw e;
          }
          if (node.b) this.execStmt(node.b, frame);
        }
        return;
      }
      case 'DoStmt': {
        while (true) {
          try {
            this.execStmt(node.a, frame);
          } catch (e) {
            if (e instanceof BreakSig) return;
            if (!(e instanceof ContinueSig)) throw e;
          }
          if (!truthy(this.evalExpr(node.b, frame))) return;
        }
      }
      case 'ForStmt': this.execFor(node, frame); return;
      case 'LoopStmt': {
        while (true) {
          try { this.execStmt(node.a, frame); }
          catch (e) {
            if (e instanceof BreakSig) break;
            if (!(e instanceof ContinueSig)) throw e;
          }
        }
        return;
      }
      case 'BreakStmt': throw new BreakSig();
      case 'ContinueStmt': throw new ContinueSig();
      case 'MatchStmt': this.execMatch(node, frame); return;
      case 'AfterStmt':
        frame.cleanups.push({ node: node.a, errOnly: node.text === 'after_err' });
        return;
      case 'RaiseStmt':
        throw new RaiseSig(asWord(this.evalExpr(node.a, frame)));
      case 'ExprStmt':
        if (node.a && node.a.k === 'Block') this.execStmt(node.a, frame);
        else this.evalExpr(node.a, frame);
        return;
      case 'StaticDecl': {
        const v = node.b ? this.evalExpr(node.b, frame) : 0n;
        if (!this.statics.has(node.text)) this.statics.set(node.text, { value: v });
        return;
      }
      default:
        this.evalExpr(node, frame);
    }
  }

  execFor(node, frame) {
    const it = this.evalExpr(node.a, frame);
    const runBody = (idxVal, elemVal) => {
      frame.scopes.push(new Map());
      try {
        if (node.c) {
          frame.scopes[frame.scopes.length - 1].set(node.text, { v: idxVal });
          frame.scopes[frame.scopes.length - 1].set(node.c.text, { v: elemVal });
        } else {
          frame.scopes[frame.scopes.length - 1].set(node.text, { v: elemVal });
        }
        this.execStmt(node.b, frame);
      } catch (e) {
        frame.scopes.pop();
        if (e instanceof BreakSig) return false;
        if (!(e instanceof ContinueSig)) throw e;
        return true;
      }
      frame.scopes.pop();
      return true;
    };
    if (it && typeof it === 'object' && it.__range) {
      const [lo, hi] = it.__range;
      for (let v = lo; v < hi; v++) {
        if (!runBody(BigInt(v), BigInt(v))) break;
      }
      return;
    }
    const len = this.lenOf(it);
    for (let i = 0; i < len; i++) {
      const elem = this.elemLoad(it, i);
      if (!runBody(BigInt(i), elem)) break;
    }
  }

  execMatch(node, frame) {
    const subj = this.evalExpr(node.a, frame);
    for (const arm of node.kids) {
      let matched = false;
      let payload = 0n;
      if (arm.text === 'otherwise') {
        matched = true;
      } else if (arm.text.startsWith('#')) {
        matched = typeof subj === 'bigint' && subj === arm.num;
      } else if (typeof subj === 'bigint') {
        const tyName = this.typeOf.get(Number(subj));
        const ty = tyName ? this.types.get(tyName) : null;
        const tag = ty && ty.tags.get(arm.text);
        if (tag && this.word(subj) === BigInt(tag.id)) {
          matched = true;
          payload = ty.tags.size >= 0 ? this.word(Number(subj) + 8) : 0n;
        }
      }
      if (matched) {
        frame.scopes.push(new Map());
        try {
          if (arm.a) frame.scopes[frame.scopes.length - 1].set(arm.a.text, { v: payload });
          this.execBody(arm.b, frame);
        } finally {
          frame.scopes.pop();
        }
        return;
      }
    }
  }

  /* ---- locations ---- */

  resolveLoc(node, frame) {
    if (node.k === 'Name') {
      const box = this.lookupBox(frame, node.text);
      if (box) return { get: () => box.v, set: (v) => { box.v = v; } };
      const st = this.statics.get(node.text);
      if (st) return { get: () => st.value, set: (v) => { st.value = v; } };
      throw new Trap(`assignment to undefined name '${node.text}'`);
    }
    if (node.k === 'Member') {
      const base = this.evalExpr(node.a, frame);
      const off = this.fieldAddr(base, node.text);
      return { get: () => this.loadField(base, node.text), set: (v) => this.storeField(base, node.text, v) };
    }
    if (node.k === 'Index') {
      const base = this.evalExpr(node.a, frame);
      const idx = asWord(this.evalExpr(node.b, frame));
      return {
        get: () => this.elemLoad(base, Number(idx)),
        set: (v) => this.elemStore(base, Number(idx), v),
      };
    }
    if (node.k === 'Unary' && node.text === '*') {
      const ptr = this.evalExpr(node.a, frame);
      return {
        get: () => this.derefLoad(ptr),
        set: (v) => this.derefStore(ptr, v),
      };
    }
    throw new Trap('not an assignable location');
    void off;
  }

  execAssign(node, frame) {
    const loc = this.resolveLoc(node.a, frame);
    let v = this.evalExpr(node.b, frame);
    if (node.text !== '=') {
      const cur = loc.get();
      const op = node.text.slice(0, -1);
      v = this.applyBinary(op, cur, v);
    }
    loc.set(v);
  }

  fieldIndex(tyName, field) {
    const ty = this.types.get(tyName);
    if (!ty) return -1;
    return ty.fields.findIndex(f => f.name === field);
  }

  fieldAddr(base, field) {
    const off = this.sliceOff(base);
    const tyName = this.typeOf.get(off);
    const idx = tyName ? this.fieldIndex(tyName, field) : -1;
    if (idx < 0) throw new Trap(`unknown field '${field}'`);
    return off + idx * 8;
  }

  loadField(base, field) {
    const off = this.sliceOff(base);
    const tyName = this.typeOf.get(off);
    const idx = this.fieldIndex(tyName || '', field);
    const ty = this.types.get(tyName || '');
    const f = ty && ty.fields[idx];
    if (f && isFloatTy(f.ty)) {
      this.checkOff(off + idx * 8, 8);
      return this.dv.getFloat64(off + idx * 8, true);
    }
    return this.word(off + idx * 8);
  }

  storeField(base, field, v) {
    const off = this.sliceOff(base);
    const tyName = this.typeOf.get(off);
    const idx = this.fieldIndex(tyName || '', field);
    const ty = this.types.get(tyName || '');
    const f = ty && ty.fields[idx];
    if (f && isFloatTy(f.ty)) {
      this.checkOff(off + idx * 8, 8);
      this.dv.setFloat64(off + idx * 8, this.toNum(v), true);
      return;
    }
    this.setWord(off + idx * 8, v);
  }

  toNum(v) {
    if (typeof v === 'number') return v;
    return Number(asWord(v));
  }

  derefLoad(ptr) {
    const off = this.sliceOff(ptr);
    const box = this.linked.get(off);
    if (box) return box.v;
    return this.word(off);
  }

  derefStore(ptr, v) {
    const off = this.sliceOff(ptr);
    const box = this.linked.get(off);
    if (box) box.v = v;
    this.setWord(off, typeof v === 'bigint' ? v : BigInt(Math.trunc(v)));
  }

  lenOf(v) {
    if (typeof v !== 'bigint') throw new Trap('.len on a non-integer value');
    const off = Number(v);
    if (this.stringPtrs.has(off)) return this.stringPtrs.get(off);
    if (this.viewPtrs.has(off)) return Number(-this.word(off) - 1n);
    if (this.arrayPtrs.has(off)) return Number(this.word(off));
    return Number(this.word(off));
  }

  elemLoad(base, idx) {
    if (typeof base !== 'bigint') throw new Trap('indexing a non-pointer value');
    const off = Number(base);
    if (this.stringPtrs.has(off)) {
      const len = this.stringPtrs.get(off);
      if (idx < 0 || idx >= len) throw new Trap('string index out of range');
      return BigInt(this.byteAt(off + idx));
    }
    if (this.viewPtrs.has(off)) {
      const len = Number(-this.word(off) - 1n);
      if (idx < 0 || idx >= len) throw new Trap('index out of range');
      const root = Number(this.word(off + 8));
      const start = Number(this.word(off + 16));
      return this.word(root + (start + idx) * 8);
    }
    if (this.arrayPtrs.has(off)) {
      const len = Number(this.word(off));
      if (idx < 0 || idx >= len) throw new Trap('index out of range');
      return this.word(off + 8 + idx * 8);
    }
    return this.word(off + idx * 8);
  }

  elemStore(base, idx, v) {
    if (typeof base !== 'bigint') throw new Trap('indexing a non-pointer value');
    const off = Number(base);
    if (this.stringPtrs.has(off)) {
      const len = this.stringPtrs.get(off);
      if (idx < 0 || idx >= len) throw new Trap('string index out of range');
      this.setByte(off + idx, v);
      return;
    }
    if (this.viewPtrs.has(off)) {
      const len = Number(-this.word(off) - 1n);
      if (idx < 0 || idx >= len) throw new Trap('index out of range');
      const root = Number(this.word(off + 8));
      const start = Number(this.word(off + 16));
      this.setWord(root + (start + idx) * 8, v);
      return;
    }
    if (this.arrayPtrs.has(off)) {
      const len = Number(this.word(off));
      if (idx < 0 || idx >= len) throw new Trap('index out of range');
      this.setWord(off + 8 + idx * 8, v);
      return;
    }
    this.setWord(off + idx * 8, v);
  }

  makeView(base, lo, hi) {
    const off = this.sliceOff(base);
    let root;
    let start;
    let total;
    if (this.viewPtrs.has(off)) {
      root = Number(this.word(off + 8));
      start = Number(this.word(off + 16));
      total = Number(-this.word(off) - 1n);
    } else if (this.arrayPtrs.has(off)) {
      root = off;
      start = 0;
      total = Number(this.word(off));
    } else if (this.stringPtrs.has(off)) {
      const bytes = this.u8.subarray(off + lo, off + hi);
      return this.intern(bytes.slice());
    } else {
      throw new Trap('slicing a non-array value');
    }
    if (lo < 0 || hi < lo || hi > total) throw new Trap('slice out of range');
    const len = hi - lo;
    const voff = this.alloc(24);
    this.dv.setBigInt64(voff, BigInt(-len - 1), true);
    this.setWord(voff + 8, BigInt(root));
    this.setWord(voff + 16, BigInt(start + lo));
    this.viewPtrs.add(voff);
    return BigInt(voff);
  }

  allocArray(elems) {
    const off = this.alloc((elems.length + 1) * 8);
    this.dv.setBigInt64(off, BigInt(elems.length), true);
    elems.forEach((v, i) => {
      if (typeof v === 'number') this.dv.setFloat64(off + 8 + i * 8, v, true);
      else this.setWord(off + 8 + i * 8, v);
    });
    this.arrayPtrs.add(off);
    return BigInt(off);
  }

  allocRecord(typeName, nfields) {
    const off = this.alloc(Math.max(1, nfields) * 8);
    for (let i = 0; i < nfields; i++) this.setWord(off + i * 8, 0n);
    if (typeName) this.typeOf.set(off, typeName);
    return off;
  }

  /* ---- arithmetic ---- */

  arith(op, a, b) {
    if (typeof a === 'number' || typeof b === 'number') {
      const x = this.toNum(a);
      const y = this.toNum(b);
      switch (op) {
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        case '/': return y === 0 ? (x === 0 ? NaN : Infinity * Math.sign(x)) : x / y;
        case '%': return x % y;
        default: throw new Trap('bad float arithmetic');
      }
    }
    const x = asWord(a);
    const y = asWord(b);
    switch (op) {
      case '+': return chk(x + y);
      case '-': return chk(x - y);
      case '*': return chk(x * y);
      case '/':
        if (y === 0n) throw new Trap('division by zero');
        return chk(x / y);
      case '%':
        if (y === 0n) throw new Trap('division by zero');
        return chk(x % y);
      default: throw new Trap('bad arithmetic');
    }
  }

  castValue(v, ty) {
    if (ty === 'f32' || ty === 'f64') return this.toNum(v);
    if (typeof v === 'number') v = BigInt(Math.trunc(v));
    else v = asWord(v);
    switch (ty) {
      case 'u8': case 'byte': return BigInt.asUintN(8, v);
      case 'i8': return BigInt.asIntN(8, v);
      case 'u16': return BigInt.asUintN(16, v);
      case 'i16': return BigInt.asIntN(16, v);
      case 'u32': return BigInt.asUintN(32, v);
      case 'i32': return BigInt.asIntN(32, v);
      case 'bool': return v !== 0n ? 1n : 0n;
      default: return v;
    }
  }

  evalExpr(node, frame) {
    this.step();
    if (!node) return 0n;
    switch (node.k) {
      case 'IntLit': return node.num;
      case 'FloatLit': return node.num;
      case 'BoolLit': return node.text === 'true' ? 1n : 0n;
      case 'StrLit': return this.intern(node.bytes);
      case 'NoneLit': return 0n;
      case 'Name': return this.evalName(node, frame);
      case 'Binary': return this.evalBinary(node, frame);
      case 'Unary': return this.evalUnary(node, frame);
      case 'Lift': return this.evalExpr(node.a, frame);
      case 'Unwrap': {
        const v = this.evalExpr(node.a, frame);
        if (typeof v === 'bigint' && v === 0n) throw new Trap('unwrap of none');
        return v;
      }
      case 'Fallback': {
        const a = this.evalExpr(node.a, frame);
        const none = (typeof a === 'bigint' && a === 0n) || (typeof a === 'number' && a === 0);
        return none ? this.evalExpr(node.b, frame) : a;
      }
      case 'Call': return this.evalCall(node, frame);
      case 'Member': return this.evalMember(node, frame);
      case 'Index': return this.evalIndex(node, frame);
      case 'StructLit': return this.evalStructLit(node, frame);
      case 'ArrayLit': {
        const elems = node.kids.map(k => this.evalExpr(k, frame));
        if (elems.length === 1 && elems[0] && typeof elems[0] === 'object' && elems[0].__range) {
          throw new Trap('range used as a value');
        }
        return this.allocArray(elems);
      }
      case 'Rescue': return this.evalRescue(node, frame);
      case 'Block': this.execStmt(node, frame); return 0n;
      case 'Quote': case 'Unquote':
        throw new Trap('macro fragment reached the interpreter');
      default:
        throw new Trap(`unsupported expression '${node.k}'`);
    }
  }

  evalName(node, frame) {
    const box = this.lookupBox(frame, node.text);
    if (box) return box.v;
    const st = this.statics.get(node.text);
    if (st) return st.value;
    if (node.text.startsWith('error.')) return errCodeFor(node.text);
    if (this.types.has(node.text)) return { __type: node.text };
    const tag = this.tags.get(node.text);
    if (tag) return this.makeEnum(tag.owner, tag.id, []);
    if (this.funcs.has(node.text)) throw new Trap(`function '${node.text}' used as a value`);
    throw new Trap(`undefined name '${node.text}' (line ${node.line})`);
  }

  evalBinary(node, frame) {
    const op = node.text;
    if (op === 'as') {
      const v = this.evalExpr(node.a, frame);
      return this.castValue(v, tyStrOf(node.b));
    }
    if (op === '..') {
      const lo = this.evalExpr(node.a, frame);
      const hi = this.evalExpr(node.b, frame);
      return { __range: [Number(asWord(lo)), Number(asWord(hi))] };
    }
    if (op === 'and') {
      const l = this.evalExpr(node.a, frame);
      if (!truthy(l)) return 0n;
      return truthy(this.evalExpr(node.b, frame)) ? 1n : 0n;
    }
    if (op === 'or') {
      const l = this.evalExpr(node.a, frame);
      if (truthy(l)) return 1n;
      return truthy(this.evalExpr(node.b, frame)) ? 1n : 0n;
    }
    const a = this.evalExpr(node.a, frame);
    const b = this.evalExpr(node.b, frame);
    return this.applyBinary(op, a, b);
  }

  applyBinary(op, a, b) {
    if (typeof a === 'number' || typeof b === 'number') {
      const x = this.toNum(a);
      const y = this.toNum(b);
      switch (op) {
        case '==': return x === y ? 1n : 0n;
        case '!=': return x !== y ? 1n : 0n;
        case '<': return x < y ? 1n : 0n;
        case '<=': return x <= y ? 1n : 0n;
        case '>': return x > y ? 1n : 0n;
        case '>=': return x >= y ? 1n : 0n;
        default: return this.arith(op, a, b);
      }
    }
    const x = asWord(a);
    const y = asWord(b);
    switch (op) {
      case '==': return x === y ? 1n : 0n;
      case '!=': return x !== y ? 1n : 0n;
      case '<': return x < y ? 1n : 0n;
      case '<=': return x <= y ? 1n : 0n;
      case '>': return x > y ? 1n : 0n;
      case '>=': return x >= y ? 1n : 0n;
      case '&': return wrap64(x & y);
      case '|': return wrap64(x | y);
      case '^': return wrap64(x ^ y);
      case '<<': return wrap64(x << (y & 63n));
      case '>>': return wrap64(x >> (y & 63n));
      default: return this.arith(op, x, y);
    }
  }

  evalUnary(node, frame) {
    if (node.text === '&') return this.addrOf(node.a, frame);
    const v = this.evalExpr(node.a, frame);
    switch (node.text) {
      case '-': return typeof v === 'number' ? -v : chk(-asWord(v));
      case 'not': return truthy(v) ? 0n : 1n;
      case '~': return wrap64(~asWord(v));
      case '*': return this.derefLoad(v);
      default: throw new Trap(`bad unary operator '${node.text}'`);
    }
  }

  addrOf(node, frame) {
    if (node.k === 'Name') {
      const box = this.lookupBox(frame, node.text);
      if (!box) {
        const st = this.statics.get(node.text);
        if (st) {
          const off = this.alloc(8);
          this.linked.set(off, { get v() { return st.value; }, set v(x) { st.value = x; } });
          return BigInt(off);
        }
        throw new Trap(`address of undefined name '${node.text}'`);
      }
      const off = this.alloc(8);
      this.setWord(off, typeof box.v === 'bigint' ? box.v : 0n);
      this.linked.set(off, box);
      return BigInt(off);
    }
    if (node.k === 'Member') {
      const base = this.evalExpr(node.a, frame);
      return BigInt(this.fieldAddr(base, node.text));
    }
    if (node.k === 'Index') {
      const base = this.evalExpr(node.a, frame);
      const idx = Number(asWord(this.evalExpr(node.b, frame)));
      const boff = this.sliceOff(base);
      if (this.viewPtrs.has(boff)) {
        const root = Number(this.word(boff + 8));
        const start = Number(this.word(boff + 16));
        return BigInt(root + (start + idx) * 8);
      }
      if (this.arrayPtrs.has(boff)) return BigInt(boff + 8 + idx * 8);
      return BigInt(boff + idx * 8);
    }
    return this.evalExpr(node, frame);
  }

  evalMember(node, frame) {
    if (node.a.k === 'Name' && this.types.has(node.a.text) && !this.lookupBox(frame, node.a.text)) {
      const ty = this.types.get(node.a.text);
      const tag = ty.tags.get(node.text);
      if (tag) return this.makeEnum(node.a.text, tag.id, []);
      throw new Trap(`type '${node.a.text}' has no value '${node.text}'`);
    }
    const base = this.evalExpr(node.a, frame);
    if (base && typeof base === 'object' && base.__type) {
      const ty = this.types.get(base.__type);
      const tag = ty && ty.tags.get(node.text);
      if (tag) return this.makeEnum(base.__type, tag.id, []);
      throw new Trap(`type '${base.__type}' has no value '${node.text}'`);
    }
    if (node.text === 'len') return BigInt(this.lenOf(base));
    return this.loadField(base, node.text);
  }

  evalIndex(node, frame) {
    if (node.b && node.b.k === 'Binary' && node.b.text === '..') {
      const base = this.evalExpr(node.a, frame);
      const lo = Number(asWord(this.evalExpr(node.b.a, frame)));
      const hi = Number(asWord(this.evalExpr(node.b.b, frame)));
      return this.makeView(base, lo, hi);
    }
    const base = this.evalExpr(node.a, frame);
    const idx = Number(asWord(this.evalExpr(node.b, frame)));
    return this.elemLoad(base, idx);
  }

  makeEnum(owner, tagId, payload) {
    const off = this.alloc((1 + payload.length) * 8);
    this.dv.setBigInt64(off, BigInt(tagId), true);
    payload.forEach((v, i) => this.setWord(off + 8 + i * 8, typeof v === 'bigint' ? v : 0n));
    this.typeOf.set(off, owner);
    return BigInt(off);
  }

  evalStructLit(node, frame) {
    const ty = this.types.get(node.text);
    if (!ty) throw new Trap(`unknown type '${node.text}'`);
    if (ty.kind === 'alias') {
      const target = this.types.get(ty.target);
      if (!target) throw new Trap(`unknown type '${node.text}'`);
      return this.evalStructLitWith(target, node, frame);
    }
    return this.evalStructLitWith(ty, node, frame);
  }

  evalStructLitWith(ty, node, frame) {
    const off = this.allocRecord(ty.name, Math.max(1, ty.fields.length));
    for (const f of node.kids) {
      const idx = ty.fields.findIndex(x => x.name === f.text);
      if (idx < 0) throw new Trap(`unknown field '${f.text}' on '${ty.name}'`);
      const v = this.evalExpr(f.a, frame);
      const fld = ty.fields[idx];
      if (isFloatTy(fld.ty)) this.dv.setFloat64(off + idx * 8, this.toNum(v), true);
      else this.setWord(off + idx * 8, typeof v === 'bigint' ? v : 0n);
    }
    return BigInt(off);
  }

  evalRescue(node, frame) {
    try {
      return this.evalExpr(node.a, frame);
    } catch (e) {
      if (!(e instanceof RaiseSig)) throw e;
      this.err = 0n;
      frame.scopes.push(new Map());
      try {
        frame.scopes[frame.scopes.length - 1].set(node.text, { v: e.code });
        if (node.b && node.b.k === 'Block') {
          this.execStmt(node.b, frame);
          return 0n;
        }
        return this.evalExpr(node.b, frame);
      } finally {
        frame.scopes.pop();
      }
    }
  }

  evalArgs(holder, frame) {
    if (!holder) return [];
    return holder.kids.map(k => this.evalExpr(k, frame));
  }

  evalCall(node, frame) {
    const callee = node.a;
    if (callee.k === 'Name' && callee.text.startsWith('$')) {
      const args = this.evalArgs(node.b, frame);
      return this.intrinsic(callee.text, args);
    }
    if (callee.k === 'Member') return this.evalMemberCall(node, frame);
    if (callee.k === 'Index' && callee.a.k === 'Name') {
      const fake = { ...node, a: callee.a };
      return this.evalCall(fake, frame);
    }
    if (callee.k === 'Name') {
      const args = this.evalArgs(node.b, frame);
      const def = this.funcs.get(callee.text);
      if (def) {
        const v = this.invoke(def, args);
        this.propCheck();
        return v;
      }
      const tag = this.tags.get(callee.text);
      if (tag) return this.makeEnum(tag.owner, tag.id, args);
      throw new Trap(`call to undefined function '${callee.text}' (line ${node.line})`);
    }
    this.evalExpr(callee, frame);
    this.evalArgs(node.b, frame);
    throw new Trap('value is not callable');
  }

  evalMemberCall(node, frame) {
    const m = node.a;
    let owner = null;
    let receiver = null;
    let isType = false;
    if (m.a.k === 'Name' && this.types.has(m.a.text) && !this.lookupBox(frame, m.a.text)) {
      owner = m.a.text;
      isType = true;
    } else {
      receiver = this.evalExpr(m.a, frame);
      if (receiver && typeof receiver === 'object' && receiver.__type) {
        owner = receiver.__type;
        isType = true;
        receiver = null;
      } else if (typeof receiver === 'bigint') {
        owner = this.typeOf.get(Number(receiver)) || null;
      }
    }
    const args = this.evalArgs(node.b, frame);
    if (owner) {
      const ty = this.types.get(owner);
      const tag = ty && ty.tags.get(m.text);
      if (tag && isType) return this.makeEnum(owner, tag.id, args);
      const def = this.funcs.get(`${owner}.${m.text}`);
      if (def) {
        const params = def.kids || [];
        const wantsSelf = params.length > 0 && params[0].text === 'self';
        const finalArgs = wantsSelf ? [receiver === null ? 0n : receiver, ...args] : args;
        const v = this.invoke(def, finalArgs);
        this.propCheck();
        return v;
      }
    }
    throw new Trap(`no method '${m.text}' (line ${node.line})`);
  }

  /* ---- intrinsics ---- */

  writeOut(fd, bytes) {
    const text = new TextDecoder().decode(bytes);
    if (fd === 1n) {
      this.host.writeStdout(text);
      return BigInt(bytes.length);
    }
    if (fd === 2n) {
      this.host.writeStderr(text);
      return BigInt(bytes.length);
    }
    const r = this.host.writeFd ? this.host.writeFd(Number(fd), bytes) : -1;
    return BigInt(r);
  }

  intrinsic(name, args) {
    const a0 = args[0];
    const a1 = args[1];
    const a2 = args[2];
    switch (name) {
      case '$alloc': return BigInt(this.alloc(Number(asWord(a0))));
      case '$len': return BigInt(this.lenOf(a0));
      case '$push': return this.intrPush(a0, a1);
      case '$peek8': return BigInt(this.byteAt(this.sliceOff(a0)));
      case '$poke8': this.setByte(this.sliceOff(a0), a1); return 0n;
      case '$peek32': return BigInt(this.word32(this.sliceOff(a0)));
      case '$poke32': this.setWord32(this.sliceOff(a0), a1); return 0n;
      case '$peek64': return this.word(this.sliceOff(a0));
      case '$poke64': this.setWord(this.sliceOff(a0), a1); return 0n;
      case '$copy': {
        const n = Number(asWord(a2));
        const dst = this.sliceOff(a0);
        const src = this.sliceOff(a1);
        this.checkOff(dst, n);
        this.checkOff(src, n);
        this.u8.set(this.u8.slice(src, src + n), dst);
        return 0n;
      }
      case '$write': {
        const n = Number(asWord(a2));
        const off = this.sliceOff(a1);
        this.checkOff(off, n);
        return this.writeOut(asWord(a0), this.u8.subarray(off, off + n));
      }
      case '$read': {
        const n = Number(asWord(a2));
        const off = this.sliceOff(a1);
        this.checkOff(off, n);
        const got = this.host.read(Number(asWord(a0)), this.u8, off, n);
        return BigInt(got);
      }
      case '$open': {
        const path = this.cstr(this.sliceOff(a0));
        return BigInt(this.host.open(path, Number(asWord(a1)), Number(asWord(a2))));
      }
      case '$close': this.host.close(Number(asWord(a0))); return 0n;
      case '$exit': throw new ExitSig(Number(asWord(a0)));
      case '$print': return this.printStr(asWord(a0), false);
      case '$println': return this.printStr(asWord(a0), true);
      case '$add_wrap': return wrap64(asWord(a0) + asWord(a1));
      case '$sub_wrap': return wrap64(asWord(a0) - asWord(a1));
      case '$mul_wrap': return wrap64(asWord(a0) * asWord(a1));
      case '$socket': case '$bind': case '$listen': case '$accept':
      case '$fcntl': case '$select': case '$gettimeofday':
        throw new Trap(`${name} is not available in the playground`);
      default:
        throw new Trap(`unknown intrinsic '${name}'`);
    }
  }

  printStr(ptr, newline) {
    const off = this.sliceOff(ptr);
    const len = this.strlen(off);
    const bytes = this.u8.subarray(off, off + len);
    this.writeOut(1n, bytes);
    if (newline) {
      this.writeOut(1n, new Uint8Array([10]));
      return 0n;
    }
    return BigInt(len);
  }

  intrPush(arr, val) {
    const off = this.sliceOff(arr);
    let elems;
    if (this.viewPtrs.has(off)) {
      const len = Number(-this.word(off) - 1n);
      const root = Number(this.word(off + 8));
      const start = Number(this.word(off + 16));
      elems = [];
      for (let i = 0; i < len; i++) elems.push(this.word(root + (start + i) * 8));
    } else if (this.arrayPtrs.has(off)) {
      const len = Number(this.word(off));
      elems = [];
      for (let i = 0; i < len; i++) elems.push(this.word(off + 8 + i * 8));
    } else {
      throw new Trap('$push on a non-array value');
    }
    elems.push(typeof val === 'bigint' ? val : 0n);
    return this.allocArray(elems);
  }
}

/* ---- prepare + run ---- */

async function prepare(source, host) {
  const seen = new Set();
  const dirOf = (p) => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
  const joinDir = (a, b) => (!a ? b : !b ? a : a.endsWith('/') ? a + b : a + '/' + b);
  const canon = (dir, p) => {
    const full = p.startsWith('std/') ? p : joinDir(dir, p);
    const parts = [];
    for (const seg of full.split('/')) {
      if (seg === '' || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return parts.join('/');
  };
  async function load(text, stack, dir) {
    const prog = new Parser(lex(text)).parseProgram();
    const out = [];
    for (const d of prog.kids) {
      if (d.k === 'Use') {
        const path = d.text;
        const key = canon(dir, path);
        if (seen.has(key)) continue;
        if (stack.has(key)) throw new Error(`import cycle through '${path}'`);
        seen.add(key);
        const sub = await host.loadModule(path, dir);
        if (typeof sub !== 'string') throw new Error(`module '${path}' could not be loaded`);
        const subDir = path.startsWith('std/') ? '' : joinDir(dir, dirOf(path));
        const subProg = await load(sub, new Set([...stack, key]), subDir);
        out.push(...subProg.kids);
      } else {
        out.push(d);
      }
    }
    prog.kids = out;
    return prog;
  }
  const prog = await load(source, new Set(), host.baseDir || '');
  return expandMacros(prog);
}

async function run(source, host) {
  const prog = await prepare(source, host);
  const interp = new Interp(host);
  interp.buildProgram(prog);
  const main = interp.funcs.get('main');
  if (!main) throw new Trap('no main function defined');
  let exit = 0;
  try {
    const v = interp.invoke(main, []);
    if (interp.err !== 0n) {
      throw new Trap(`program ended with error ${interp.err} unhandled`);
    }
    exit = Number(typeof v === 'bigint' ? v : BigInt(Math.trunc(v)));
  } catch (e) {
    if (e instanceof ExitSig) exit = e.code;
    else throw e;
  }
  return exit;
}

function browserHost() {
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
    loadModule: async (path) => {
      if (!path.startsWith('std/')) throw new Error(`module '${path}' is not available in the playground (only std/… modules)`);
      const name = path.slice(4).replace(/\.sld$/, '');
      const res = await fetch(`std/${name}.sld`);
      if (!res.ok) throw new Error(`module '${path}' could not be loaded`);
      return await res.text();
    },
  };
}

/* ---- exports ---- */

const api = { run, prepare, lex, Parser, Interp, Trap, ParseError };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.SolidifyPlayground = api;

/* ---- browser UI ---- */

const PRESETS = {
  hello: String.raw`export func main() -> int {
    $write(1, "Hello, world!\n", 14);
    return 0;
}`,
  stdio: String.raw`use "std/io";

export func main() -> int {
    println("Hello from std/io!");
    print_int(21 * 2);
    println("");
    return 42;
}`,
  fizzbuzz: String.raw`use "std/io";

export func main() -> int {
    for i in 1..16 {
        if i % 15 == 0 {
            println("FizzBuzz");
        } else if i % 3 == 0 {
            println("Fizz");
        } else if i % 5 == 0 {
            println("Buzz");
        } else {
            print_int(i);
            println("");
        }
    }
    return 0;
}`,
  fib: String.raw`use "std/io";

func fib(n: int) -> int {
    if n < 2 {
        return n;
    }
    return fib(n - 1) + fib(n - 2);
}

export func main() -> int {
    for i in 0..10 {
        print_int(fib(i));
        print(" ");
    }
    println("");
    return 0;
}`,
  library: String.raw`use "std/assert";
use "std/io";
use "std/math";
use "std/sort";
use "std/str";

export func main() -> int {
    let mut xs = [9, 2, 7, 1, 8, 3];
    sort(xs);
    require(xs[0] == 1 and xs[5] == 9);
    require(sum(xs) == 30);
    require(gcd(84, 36) == 12);
    require(parse_int("2026") == 2026);
    require(str_eq("solid", "solid"));
    print("sorted: ");
    for i, v in xs {
        if i > 0 {
            print(", ");
        }
        print_int(v);
    }
    println("");
    return 42;
}`,
  shapes: String.raw`use "std/io";

type Square = { side: int };

impl Square {
    func area(self: *Square) -> int {
        return self.side * self.side;
    }
}

export func main() -> int {
    let s = Square { side: 9 };
    print("area = ");
    print_int(s.area());
    println("");
    return 0;
}`,
};

const AC_KEYWORDS = ['export', 'func', 'let', 'mut', 'if', 'else', 'while', 'do', 'for', 'in',
  'loop', 'break', 'continue', 'return', 'match', 'otherwise', 'type', 'enum', 'class',
  'interface', 'impl', 'errors', 'static', 'macro', 'quote', 'unquote', 'use', 'as', 'and',
  'or', 'not', 'raise', 'rescue', 'after', 'after_err', 'self', 'const', 'true', 'false',
  'none', 'any', 'void'];
const AC_TYPES = ['int', 'uint', 'u8', 'u16', 'u32', 'u64', 'usize', 'i8', 'i16', 'i32', 'i64',
  'f32', 'f64', 'bool', 'byte', 'str'];
const AC_INTRINSICS = [
  ['$alloc(', 'bytes -> ptr'], ['$write(', 'fd, buf, n'], ['$read(', 'fd, buf, n'],
  ['$open(', 'path, flags, mode'], ['$close(', 'fd'], ['$print(', 'string'], ['$println(', 'string'],
  ['$peek8(', 'ptr'], ['$poke8(', 'ptr, byte'], ['$peek32(', 'ptr'], ['$poke32(', 'ptr, v'],
  ['$peek64(', 'ptr'], ['$poke64(', 'ptr, v'], ['$copy(', 'dst, src, n'], ['$len(', 'array'],
  ['$push(', 'array, value'], ['$add_wrap(', 'a, b'], ['$sub_wrap(', 'a, b'], ['$mul_wrap(', 'a, b'],
  ['$exit(', 'status'], ['$socket(', '2, 1, 0'], ['$bind(', 'fd, addr, 16'], ['$listen(', 'fd, backlog'],
  ['$accept(', 'fd, 0, 0'], ['$fcntl(', 'fd, 4, 4'], ['$select(', 'nfds, fds, 0, tv'],
  ['$gettimeofday(', 'tv, 0'],
];
const AC_STD = ['print(', 'println(', 'print_int(', 'eprint(', 'eprintln(', 'write_file(', 'read_file(',
  'str_len(', 'str_eq(', 'starts_with(', 'parse_int(', 'abs(', 'min(', 'max(', 'clamp(', 'gcd(',
  'pow(', 'is_prime(', 'sort(', 'sum(', 'mem_zero(', 'mem_copy(', 'words_copy(', 'assert_eq(',
  'require(', 'buf_new(', 'buf_put8(', 'buf_put32(', 'buf_put64(', 'buf_put_bytes(', 'buf_put_cstr(',
  'buf_put_zeros(', 'buf_patch32(', 'buf_patch64(', 'kv_new(', 'kv_set(', 'kv_get(', 'kv_del('];
const AC_SNIPPETS = [
  ['main', 'export func main() -> int {\n  |\n  return 0;\n}'],
  ['func', 'func name() -> int {\n  |\n  return 0;\n}'],
  ['for-range', 'for i in 0..n {\n  |\n}'],
  ['for-each', 'for v in xs {\n  |\n}'],
  ['for-index', 'for i, v in xs {\n  |\n}'],
  ['while', 'while cond {\n  |\n}'],
  ['struct', 'type Name = { field: int };'],
  ['enum', 'type Name = enum {\n  A,\n  B(value: int),\n};'],
  ['class', 'class Name {\n  field: int;\n}'],
  ['match', 'match x {\n  A => { | },\n  otherwise => { },\n}'],
  ['set', 'SET '],
];

function acCandidates() {
  const out = [];
  for (const k of AC_KEYWORDS) out.push({ label: k, insert: k, detail: 'keyword' });
  for (const t of AC_TYPES) out.push({ label: t, insert: t, detail: 'type' });
  for (const [label, detail] of AC_INTRINSICS) out.push({ label, insert: label + ')', detail: 'intrinsic ' + detail, caret: label.length });
  for (const label of AC_STD) out.push({ label, insert: label + ')', detail: 'std', caret: label.length });
  for (const [label, insert] of AC_SNIPPETS) out.push({ label, insert, detail: 'snippet' });
  return out;
}

function initUI() {
  const ta = document.getElementById('pg-editor');
  if (!ta) return;
  const hl = document.getElementById('pg-hl');
  const pre = document.getElementById('pg-pre');
  const gutter = document.getElementById('pg-gutter');
  const out = document.getElementById('pg-out');
  const status = document.getElementById('pg-status');
  const runBtn = document.getElementById('pg-run');
  const clearBtn = document.getElementById('pg-clear');
  const presetSel = document.getElementById('pg-preset');
  const acBox = document.getElementById('pg-ac');
  const shell = document.getElementById('pg-shell');
  const posEl = document.getElementById('pg-pos');
  const fdec = document.getElementById('pg-fdec');
  const finc = document.getElementById('pg-finc');
  let fontPx = 13;

  function updatePos() {
    if (!posEl) return;
    const upto = ta.value.slice(0, ta.selectionStart);
    const lines = upto.split('\n');
    posEl.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
  }

  const KEYWORDS = [
    'export', 'func', 'let', 'mut', 'if', 'else', 'while', 'for', 'in', 'return',
    'type', 'enum', 'match', 'impl', 'class', 'interface', 'errors', 'raise',
    'rescue', 'after_err', 'after', 'macro', 'quote', 'unquote', 'use', 'static',
    'as', 'and', 'or', 'not', 'loop', 'break', 'continue', 'otherwise', 'self',
    'const', 'true', 'false', 'none', 'do', 'any', 'extern', 'void'
  ].join('|');
  const TYPES = 'int|uint|u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64|bool|byte|void|str';
  const TOKEN = new RegExp(
    String.raw`(#[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])*')|\b(${KEYWORDS})\b|\b(${TYPES})\b|(\$[A-Za-z_]\w*)|\b(0x[0-9a-fA-F_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*)\b`,
    'gm'
  );
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function highlight(source) {
    return esc(source).replace(TOKEN,
      (m, comment, str, chr, kw, ty, intr, num) => {
        if (comment) return `<span class="c">${comment}</span>`;
        if (str) return `<span class="s">${str}</span>`;
        if (chr) return `<span class="s">${chr}</span>`;
        if (kw) return `<span class="k">${kw}</span>`;
        if (ty) return `<span class="t">${ty}</span>`;
        if (intr) return `<span class="i">${intr}</span>`;
        if (num) return `<span class="n">${num}</span>`;
        return m;
      });
  }

  const CANDS = acCandidates();
  let acList = [];
  let acIndex = 0;
  let acFragStart = 0;
  let acFrag = '';

  function render() {
    hl.innerHTML = highlight(ta.value) + '\n';
    const lines = ta.value.split('\n').length;
    let g = '';
    for (let i = 1; i <= lines; i++) g += i + '\n';
    gutter.textContent = g;
    syncScroll();
    updatePos();
  }

  function syncScroll() {
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  }

  function caretWord() {
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    const m = before.match(/[A-Za-z_$][A-Za-z0-9_$]*$/);
    return { frag: m ? m[0] : '', start: pos - (m ? m[0].length : 0) };
  }

  function closeAc() {
    acList = [];
    acBox.hidden = true;
    acBox.innerHTML = '';
  }

  function updateAc() {
    const { frag, start } = caretWord();
    acFrag = frag;
    acFragStart = start;
    if (frag.length === 0) { closeAc(); return; }
    acList = CANDS.filter(c => c.label.startsWith(frag) && c.label !== frag).slice(0, 8);
    if (acList.length === 0) { closeAc(); return; }
    acIndex = 0;
    renderAc();
  }

  function renderAc() {
    acBox.innerHTML = acList.map((c, i) =>
      `<button type="button" class="ac-item${i === acIndex ? ' on' : ''}" data-i="${i}">` +
      `<span class="ac-label">${esc(c.label)}</span><span class="ac-detail">${esc(c.detail)}</span></button>`
    ).join('');
    acBox.querySelectorAll('.ac-item').forEach(el => {
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        acceptAc(parseInt(el.dataset.i, 10));
      });
    });
    positionAc();
    acBox.hidden = false;
  }

  function positionAc() {
    const pos = ta.selectionStart;
    const upto = ta.value.slice(0, pos);
    const lines = upto.split('\n');
    const line = lines.length - 1;
    const col = lines[line].length;
    const cs = getComputedStyle(ta);
    const lh = parseFloat(cs.lineHeight) || 20;
    const pt = parseFloat(cs.paddingTop) || 0;
    const pl = parseFloat(cs.paddingLeft) || 0;
    let ch = 8;
    try {
      const cv = document.createElement('canvas').getContext('2d');
      cv.font = cs.font;
      ch = Math.max(1, cv.measureText('M').width);
    } catch (_) { /* keep default */ }
    const shellRect = shell.getBoundingClientRect();
    const taRect = ta.getBoundingClientRect();
    let x = pl + col * ch - ta.scrollLeft;
    let y = pt + (line + 1) * lh - ta.scrollTop + 4;
    x = Math.max(0, Math.min(x, shellRect.width - 280));
    y = Math.min(y, shellRect.height - 40);
    acBox.style.left = (taRect.left - shellRect.left + x) + 'px';
    acBox.style.top = (taRect.top - shellRect.top + y) + 'px';
  }

  function acceptAc(idx) {
    const cand = acList[idx ?? acIndex];
    if (!cand) return;
    const pos = ta.selectionStart;
    let insert = cand.insert;
    let caretOff = null;
    const bar = insert.indexOf('|');
    if (bar >= 0) {
      caretOff = bar;
      insert = insert.slice(0, bar) + insert.slice(bar + 1);
    } else if (typeof cand.caret === 'number') {
      caretOff = cand.caret;
    }
    ta.setRangeText(insert, acFragStart, pos, 'end');
    if (caretOff !== null) {
      const np = acFragStart + caretOff;
      ta.setSelectionRange(np, np);
    }
    closeAc();
    render();
    ta.focus();
  }

  ta.addEventListener('input', () => { render(); updateAc(); });
  ta.addEventListener('keyup', updatePos);
  ta.addEventListener('click', updatePos);
  if (fdec && finc) {
    const applyFont = () => {
      ta.style.fontSize = fontPx + 'px';
      pre.style.fontSize = fontPx + 'px';
      gutter.style.fontSize = fontPx + 'px';
    };
    fdec.addEventListener('click', () => { fontPx = Math.max(10, fontPx - 1); applyFont(); });
    finc.addEventListener('click', () => { fontPx = Math.min(22, fontPx + 1); applyFont(); });
  }
  ta.addEventListener('scroll', () => { syncScroll(); if (!acBox.hidden) positionAc(); });
  ta.addEventListener('click', closeAc);
  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      doRun();
      return;
    }
    if (!acBox.hidden && acList.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        acIndex = (acIndex + 1) % acList.length;
        renderAc();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        acIndex = (acIndex - 1 + acList.length) % acList.length;
        renderAc();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        acceptAc();
        return;
      }
      if (e.key === 'Escape') { closeAc(); return; }
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = ta.selectionStart;
      ta.setRangeText('  ', s, ta.selectionEnd, 'end');
      render();
    }
  });

  async function doRun() {
    if (runBtn.disabled) return;
    runBtn.disabled = true;
    status.textContent = 'running…';
    status.className = 'pg-status running';
    const host = browserHost();
    try {
      const exit = await run(ta.value, host);
      out.textContent = host.stdoutText() + (host.stderrText() ? '\n[stderr]\n' + host.stderrText() : '');
      status.textContent = `exit ${exit}`;
      status.className = 'pg-status ok';
    } catch (e) {
      out.textContent = host.stdoutText() + (host.stderrText() ? '\n[stderr]\n' + host.stderrText() : '');
      status.textContent = e && e.message ? e.message : String(e);
      status.className = 'pg-status err';
    } finally {
      runBtn.disabled = false;
    }
  }

  runBtn.addEventListener('click', doRun);
  clearBtn.addEventListener('click', () => { out.textContent = ''; status.textContent = 'ready'; status.className = 'pg-status'; });
  presetSel.addEventListener('change', () => {
    const p = PRESETS[presetSel.value];
    if (p) {
      ta.value = p;
      render();
      closeAc();
    }
  });

  ta.value = PRESETS[presetSel.value] || PRESETS.hello;
  render();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUI);
  else initUI();
}
})();
