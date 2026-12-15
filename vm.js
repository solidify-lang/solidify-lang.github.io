(function () {
  'use strict';
  const S = window.SolidifyPlayground;
  const Interp = S.Interp;
  const Trap = S.Trap;

  const OP = {
    HALT: 0x00, CONST: 0x01, POP: 0x02, DUP: 0x03, SWAP: 0x04,
    LOAD: 0x05, STORE: 0x06, LOAD_G: 0x07, STORE_G: 0x08,
    ADD: 0x09, SUB: 0x0a, MUL: 0x0b, DIV: 0x0c, MOD: 0x0d,
    EQ: 0x0e, NE: 0x0f, LT: 0x10, LE: 0x11, GT: 0x12, GE: 0x13,
    BAND: 0x14, BOR: 0x15, BXOR: 0x16, SHL: 0x17, SHR: 0x18,
    NOT: 0x19, NEG: 0x1a, BNOT: 0x1b,
    JMP: 0x1c, JZ: 0x1d, JNZ: 0x1e,
    CALL: 0x1f, INTR: 0x20, CALLM: 0x21, RET: 0x22,
    ARRAY: 0x23, IDX_GET: 0x24, IDX_SET: 0x25, VIEW: 0x26,
    FIELD: 0x27, FIELD_SET: 0x28, STRUCT: 0x29, CAST: 0x2a,
    RANGE: 0x2b, ENUM: 0x2c, TAG_EQ: 0x2d, PAYLOAD: 0x2e,
    LOC_NAME: 0x2f, LOC_FIELD: 0x30, LOC_INDEX: 0x31, LOC_DEREF: 0x32,
    LOC_GET: 0x33, LOC_STORE: 0x34,
    PUSH_HANDLER: 0x35, POP_HANDLER: 0x36, RAISE: 0x37,
    ITER_INIT: 0x38, ITER_NEXT: 0x39,
    SAVE: 0x3a, LOAD_TEMP: 0x3b, APPLY: 0x3c, LOC_ADDR: 0x3d, CLEANUP_END: 0x3e, ERROR: 0x3f,
    RESOLVE: 0x40
  };

  class Unsupported extends Error {}

  class Buf {
    constructor() {
      this.bytes = new Uint8Array(256);
      this.len = 0;
      this.dv = new DataView(this.bytes.buffer);
    }
    ensure(n) {
      if (this.len + n <= this.bytes.length) return;
      const next = new Uint8Array(Math.max(this.bytes.length * 2, this.len + n));
      next.set(this.bytes);
      this.bytes = next;
      this.dv = new DataView(next.buffer);
    }
    u8(v) { this.ensure(1); this.dv.setUint8(this.len++, v); }
    u16(v) { this.ensure(2); this.dv.setUint16(this.len, v, true); this.len += 2; }
    u32(v) { this.ensure(4); this.dv.setUint32(this.len, v, true); this.len += 4; }
    patch32(pos, value) { this.dv.setUint32(pos, value, true); }
    pos() { return this.len; }
    finish() { return this.bytes.slice(0, this.len); }
  }

  const BINOPS = {
    '+': OP.ADD, '-': OP.SUB, '*': OP.MUL, '/': OP.DIV, '%': OP.MOD,
    '==': OP.EQ, '!=': OP.NE, '<': OP.LT, '<=': OP.LE, '>': OP.GT, '>=': OP.GE,
    '&': OP.BAND, '|': OP.BOR, '^': OP.BXOR, '<<': OP.SHL, '>>': OP.SHR
  };

  function typeName(t) {
    if (!t) return '';
    if (t.k === 'Name' || t.k === 'TypeName' || t.k === 'TypeGeneric') return t.text;
    if (t.k === 'TypePtr') return '*' + typeName(t.a);
    if (t.k === 'TypeSlice' || t.k === 'TypeArray') return '[]' + typeName(t.a);
    if (t.k === 'TypeOpt' || t.k === 'TypeErr') return typeName(t.a);
    return '';
  }

  class Compiler {
    constructor(prog) {
      this.prog = prog;
      this.constants = [];
      this.names = [];
      this.tags = [];
      this.types = new Map();
      this.funcs = [];
      this.scopes = [];
      this.loop = null;
      this.temp = 0;
      for (const d of prog.kids) this.registerType(d);
    }
    registerType(d) {
      if (d.k === 'TypeDecl' && d.a && d.a.k === 'TypeStruct') {
        this.types.set(d.text, d.a.kids.map(f => f.text));
      } else if (d.k === 'ClassDecl') {
        this.types.set(d.text, d.kids.filter(k => k.k === 'Field').map(f => f.text));
      } else if (d.k === 'TypeDecl' && d.a && d.a.k === 'TypeAlias') {
        this.types.set(d.text, []);
      } else if (d.k === 'TypeDecl' && d.a && d.a.k === 'TypeEnum') {
        this.types.set(d.text, []);
        for (const tag of d.a.kids) this.tags.push({ name: tag.text, owner: d.text, id: this.tags.length, arity: tag.kids.length });
      }
    }
    constant(v) {
      for (let i = 0; i < this.constants.length; i++) if (this.constants[i] === v) return i;
      this.constants.push(v);
      return this.constants.length - 1;
    }
    name(s) {
      let i = this.names.indexOf(s);
      if (i < 0) { this.names.push(s); i = this.names.length - 1; }
      return i;
    }
    tagIndex(name) {
      return this.tags.findIndex(t => t.name === name);
    }
    newTemp() { return '__vm_t' + (++this.temp); }

    compile() {
      for (const d of this.prog.kids) {
        if (d.k === 'FuncDecl') this.addFunction(d.text, d, false);
        else if (d.k === 'ClassDecl') {
          for (const k of d.kids) if (k.k === 'FuncDecl') this.addFunction(d.text + '.' + k.text, k, true);
        } else if (d.k === 'ImplDecl') {
          const owner = d.a && d.a.k === 'TypeName' ? d.a.text : d.text;
          for (const k of d.kids) if (k.k === 'FuncDecl') this.addFunction(owner + '.' + k.text, k, true);
        }
      }
      const main = this.funcs.find(f => f.name === 'main');
      if (!main) throw new Unsupported('no main function defined');
      return { main: this.funcs.indexOf(main), funcs: this.funcs, constants: this.constants, names: this.names, tags: this.tags };
    }

    addFunction(name, node, isMethod) {
      const buf = new Buf();
      const fn = { name, node, code: null, dv: null, argc: (node.kids || []).length, isMethod };
      const index = this.funcs.push(fn) - 1;
      this.scopes = [new Set((node.kids || []).map(p => p.text))];
      this.loop = null;
      if (node.b) this.block(buf, node.b);
      this.emitConst(buf, 0n);
      buf.u8(OP.RET);
      fn.code = buf.finish();
      fn.dv = new DataView(fn.code.buffer);
      return index;
    }

    emitConst(buf, v) { buf.u8(OP.CONST); buf.u16(this.constant(v)); }
    jump(buf, op) { buf.u8(op); const p = buf.len; buf.u32(0); return p; }
    patch(buf, p, target) { buf.patch32(p, target); }

    block(buf, node) {
      for (const st of node.kids || []) this.stmt(buf, st);
    }

    stmt(buf, node) {
      if (!node) return;
      switch (node.k) {
        case 'Block': this.block(buf, node); return;
        case 'LetStmt':
          this.expr(buf, node.b);
          buf.u8(node.c === 2 ? OP.STORE_G : OP.STORE);
          buf.u16(this.name(node.text));
          return;
        case 'StaticDecl':
          this.expr(buf, node.b || { k: 'IntLit', num: 0n });
          buf.u8(OP.STORE_G); buf.u16(this.name(node.text));
          return;
        case 'AssignStmt': this.assign(buf, node); return;
        case 'ExprStmt':
          if (node.a && node.a.k === 'Block') { this.block(buf, node.a); return; }
          this.expr(buf, node.a);
          buf.u8(OP.POP);
          return;
        case 'ReturnStmt':
          if (node.a) this.expr(buf, node.a); else this.emitConst(buf, 0n);
          buf.u8(OP.RET);
          return;
        case 'RaiseStmt':
          this.expr(buf, node.a);
          buf.u8(OP.RAISE);
          return;
        case 'IfStmt': {
          this.expr(buf, node.a);
          const toElse = this.jump(buf, OP.JZ);
          this.stmt(buf, node.b);
          const toEnd = this.jump(buf, OP.JMP);
          this.patch(buf, toElse, buf.len);
          if (node.c) this.stmt(buf, node.c);
          this.patch(buf, toEnd, buf.len);
          return;
        }
        case 'WhileStmt': this.whileStmt(buf, node); return;
        case 'DoStmt': this.doStmt(buf, node); return;
        case 'LoopStmt': this.loopStmt(buf, node); return;
        case 'ForStmt': this.forStmt(buf, node); return;
        case 'BreakStmt': {
          if (!this.loop) throw new Unsupported('break outside a loop');
          this.loop.breaks.push(this.jump(buf, OP.JMP));
          return;
        }
        case 'ContinueStmt': {
          if (!this.loop) throw new Unsupported('continue outside a loop');
          this.loop.continues.push(this.jump(buf, OP.JMP));
          return;
        }
        case 'MatchStmt': this.matchStmt(buf, node); return;
        case 'AfterStmt': throw new Unsupported('after is not supported in bytecode mode');
        default: throw new Unsupported('statement ' + node.k);
      }
    }

    whileStmt(buf, node) {
      const start = buf.len;
      this.expr(buf, node.a);
      const exit = this.jump(buf, OP.JZ);
      const outer = this.loop;
      this.loop = { breaks: [], continues: [] };
      this.stmt(buf, node.c);
      for (const p of this.loop.continues) this.patch(buf, p, buf.len);
      if (node.b) this.stmt(buf, node.b);
      buf.u8(OP.JMP); buf.u32(start);
      this.patch(buf, exit, buf.len);
      for (const p of this.loop.breaks) this.patch(buf, p, buf.len);
      this.loop = outer;
    }

    doStmt(buf, node) {
      const start = buf.len;
      const outer = this.loop;
      this.loop = { breaks: [], continues: [] };
      this.stmt(buf, node.a);
      for (const p of this.loop.continues) this.patch(buf, p, buf.len);
      this.expr(buf, node.b);
      buf.u8(OP.JNZ); buf.u32(start);
      for (const p of this.loop.breaks) this.patch(buf, p, buf.len);
      this.loop = outer;
    }

    loopStmt(buf, node) {
      const start = buf.len;
      const outer = this.loop;
      this.loop = { breaks: [], continues: [] };
      this.stmt(buf, node.a);
      for (const p of this.loop.continues) this.patch(buf, p, start);
      buf.u8(OP.JMP); buf.u32(start);
      for (const p of this.loop.breaks) this.patch(buf, p, buf.len);
      this.loop = outer;
    }

    forStmt(buf, node) {
      this.expr(buf, node.a);
      const it = this.newTemp();
      buf.u8(OP.ITER_INIT);
      buf.u8(OP.STORE); buf.u16(this.name(it));
      const start = buf.len;
      buf.u8(OP.LOAD); buf.u16(this.name(it));
      buf.u8(OP.ITER_NEXT);
      const exit = this.jump(buf, OP.JZ);
      if (node.c) {
        buf.u8(OP.STORE); buf.u16(this.name(node.text));
        buf.u8(OP.STORE); buf.u16(this.name(node.c.text));
      } else {
        buf.u8(OP.POP);
        buf.u8(OP.STORE); buf.u16(this.name(node.text));
      }
      const outer = this.loop;
      this.loop = { breaks: [], continues: [] };
      this.stmt(buf, node.b);
      for (const p of this.loop.continues) this.patch(buf, p, buf.len);
      buf.u8(OP.JMP); buf.u32(start);
      this.patch(buf, exit, buf.len);
      for (const p of this.loop.breaks) this.patch(buf, p, buf.len);
      this.loop = outer;
    }

    matchStmt(buf, node) {
      const tmp = this.newTemp();
      this.expr(buf, node.a);
      buf.u8(OP.STORE); buf.u16(this.name(tmp));
      const endPatches = [];
      for (const arm of node.kids) {
        if (arm.text !== 'otherwise') buf.u8(OP.LOAD), buf.u16(this.name(tmp));
        if (arm.text === 'otherwise') {
          this.emitConst(buf, 1n);
        } else if (arm.text && arm.text[0] === '#') {
          this.emitConst(buf, arm.num);
        } else {
          const ti = this.tagIndex(arm.text);
          if (ti < 0) throw new Unsupported('match pattern ' + arm.text);
          buf.u8(OP.TAG_EQ); buf.u16(ti);
        }
        const next = this.jump(buf, OP.JZ);
        this.scopes.push(new Set(arm.a ? [arm.a.text] : []));
        if (arm.a) {
          buf.u8(OP.LOAD); buf.u16(this.name(tmp));
          buf.u8(OP.PAYLOAD);
          buf.u8(OP.STORE); buf.u16(this.name(arm.a.text));
        }
        this.stmt(buf, arm.b);
        this.scopes.pop();
        endPatches.push(this.jump(buf, OP.JMP));
        this.patch(buf, next, buf.len);
      }
      for (const p of endPatches) this.patch(buf, p, buf.len);
    }

    assign(buf, node) {
      if (node.a.k === 'Name') {
        if (node.text === '=') {
          this.expr(buf, node.b);
        } else {
          buf.u8(OP.LOC_NAME); buf.u16(this.name(node.a.text));
          buf.u8(OP.LOC_GET);
          this.emitConst(buf, node.text.slice(0, -1));
          this.expr(buf, node.b);
          buf.u8(OP.SWAP);
          buf.u8(OP.APPLY);
        }
        buf.u8(OP.STORE); buf.u16(this.name(node.a.text));
        return;
      }
      this.location(buf, node.a);
      if (node.text === '=') {
        this.expr(buf, node.b);
      } else {
        buf.u8(OP.DUP);
        buf.u8(OP.LOC_GET);
        this.expr(buf, node.b);
        this.emitConst(buf, node.text.slice(0, -1));
        buf.u8(OP.APPLY);
      }
      buf.u8(OP.LOC_STORE);
    }

    location(buf, node) {
      if (node.k === 'Name') { buf.u8(OP.LOC_NAME); buf.u16(this.name(node.text)); return; }
      if (node.k === 'Member') {
        this.expr(buf, node.a);
        buf.u8(OP.LOC_FIELD); buf.u16(this.name(node.text));
        return;
      }
      if (node.k === 'Index') {
        this.expr(buf, node.a);
        this.expr(buf, node.b);
        buf.u8(OP.LOC_INDEX);
        return;
      }
      if (node.k === 'Unary' && node.text === '*') {
        this.expr(buf, node.a);
        buf.u8(OP.LOC_DEREF);
        return;
      }
      throw new Unsupported('assignment target ' + node.k);
    }

    expr(buf, node) {
      if (!node) { this.emitConst(buf, 0n); return; }
      switch (node.k) {
        case 'IntLit': case 'FloatLit': this.emitConst(buf, node.num); return;
        case 'BoolLit': this.emitConst(buf, node.text === 'true' ? 1n : 0n); return;
        case 'StrLit': this.emitConst(buf, { __str: new TextDecoder().decode(node.bytes) }); return;
        case 'NoneLit': this.emitConst(buf, 0n); return;
        case 'Name': this.nameExpr(buf, node.text); return;
        case 'Binary':
          if (node.text === 'as') {
            this.expr(buf, node.a);
            buf.u8(OP.CAST); buf.u16(this.constant(typeName(node.b)));
            return;
          }
          if (node.text === '..') {
            this.expr(buf, node.a); this.expr(buf, node.b);
            buf.u8(OP.RANGE);
            return;
          }
          if (node.text === 'and') {
            this.expr(buf, node.a);
            const skip = this.jump(buf, OP.JZ);
            this.expr(buf, node.b);
            buf.u8(OP.NOT); buf.u8(OP.NOT);
            const end = this.jump(buf, OP.JMP);
            this.patch(buf, skip, buf.len);
            this.emitConst(buf, 0n);
            this.patch(buf, end, buf.len);
            return;
          }
          if (node.text === 'or') {
            this.expr(buf, node.a);
            const skip = this.jump(buf, OP.JNZ);
            this.expr(buf, node.b);
            buf.u8(OP.NOT); buf.u8(OP.NOT);
            const end = this.jump(buf, OP.JMP);
            this.patch(buf, skip, buf.len);
            this.emitConst(buf, 1n);
            this.patch(buf, end, buf.len);
            return;
          }
          this.expr(buf, node.a);
          this.expr(buf, node.b);
          const op = BINOPS[node.text];
          if (op === undefined) throw new Unsupported('operator ' + node.text);
          buf.u8(op);
          return;
        case 'Unary':
          this.expr(buf, node.a);
          if (node.text === '-') buf.u8(OP.NEG);
          else if (node.text === 'not') buf.u8(OP.NOT);
          else if (node.text === '~') buf.u8(OP.BNOT);
          else if (node.text === '*') buf.u8(OP.LOC_DEREF), buf.u8(OP.LOC_GET);
          else if (node.text === '&') buf.u8(OP.LOC_ADDR);
          else throw new Unsupported('unary ' + node.text);
          return;
        case 'Lift': this.expr(buf, node.a); return;
        case 'Call': this.call(buf, node); return;
        case 'Member':
          this.expr(buf, node.a);
          buf.u8(OP.FIELD); buf.u16(this.name(node.text));
          return;
        case 'Index':
          if (node.b && node.b.k === 'Binary' && node.b.text === '..') {
            this.expr(buf, node.a); this.expr(buf, node.b.a); this.expr(buf, node.b.b);
            buf.u8(OP.VIEW);
          } else {
            this.expr(buf, node.a); this.expr(buf, node.b);
            buf.u8(OP.IDX_GET);
          }
          return;
        case 'ArrayLit':
          for (const k of node.kids || []) this.expr(buf, k);
          buf.u8(OP.ARRAY); buf.u16(node.kids ? node.kids.length : 0);
          return;
        case 'StructLit': {
          const fields = this.types.get(node.text);
          if (!fields) throw new Unsupported('unknown type ' + node.text);
          for (const f of fields) {
            const init = (node.kids || []).find(k => k.text === f);
            if (init) this.expr(buf, init.a); else this.emitConst(buf, 0n);
          }
          buf.u8(OP.STRUCT); buf.u16(this.constant(node.text)); buf.u16(fields.length);
          return;
        }
        case 'Rescue': this.rescue(buf, node); return;
        case 'Block': this.block(buf, node); return;
        case 'Unwrap':
          this.expr(buf, node.a);
          buf.u8(OP.UNWRAP);
          return;
        case 'Fallback':
          this.expr(buf, node.a);
          const done = this.jump(buf, OP.JNZ);
          this.expr(buf, node.b);
          this.patch(buf, done, buf.len);
          return;
        default: throw new Unsupported('expression ' + node.k);
      }
    }

    nameExpr(buf, text) {
      if (text.startsWith('error.')) {
        this.emitConst(buf, { __err: text.slice(6) });
        buf.u8(OP.ERROR);
        return;
      }
      buf.u8(OP.RESOLVE);
      buf.u16(this.name(text));
    }

    rescue(buf, node) {
      const handler = this.jump(buf, OP.PUSH_HANDLER);
      buf.u16(this.name(node.text));
      this.expr(buf, node.a);
      buf.u8(OP.POP_HANDLER);
      const done = this.jump(buf, OP.JMP);
      this.patch(buf, handler, buf.len);
      this.scopes.push(new Set([node.text]));
      if (node.b && node.b.k === 'Block') this.block(buf, node.b);
      else if (node.b) { this.expr(buf, node.b); buf.u8(OP.POP); }
      this.scopes.pop();
      this.emitConst(buf, 0n);
      this.patch(buf, done, buf.len);
    }

    call(buf, node) {
      const callee = node.a;
      const args = (node.b && node.b.kids) ? node.b.kids : [];
      if (callee.k === 'Name' && callee.text.startsWith('$')) {
        for (const a of args) this.expr(buf, a);
        buf.u8(OP.INTR); buf.u16(this.name(callee.text)); buf.u8(args.length);
        return;
      }
      if (callee.k === 'Name') {
        const ti = this.tagIndex(callee.text);
        if (ti >= 0) {
          for (const a of args) this.expr(buf, a);
          buf.u8(OP.ENUM); buf.u16(ti); buf.u8(args.length);
          return;
        }
        const idx = this.funcs.findIndex(f => f.name === callee.text);
        if (idx < 0) throw new Unsupported('undefined function ' + callee.text);
        for (const a of args) this.expr(buf, a);
        buf.u8(OP.CALL); buf.u16(idx); buf.u8(args.length);
        return;
      }
      if (callee.k === 'Member') {
        this.expr(buf, callee.a);
        for (const a of args) this.expr(buf, a);
        buf.u8(OP.CALLM); buf.u16(this.name(callee.text)); buf.u8(args.length);
        return;
      }
      throw new Unsupported('call target ' + callee.k);
    }
  }

  class VMReturn extends Error { constructor(v) { super('return'); this.v = v; } }
  class VMRaise extends Error { constructor(c) { super('raise'); this.code = c; } }
  class VMExit extends Error { constructor(c) { super('exit'); this.code = c; } }

  function hashErr(name) {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) { h ^= name.charCodeAt(i); h = Math.imul(h, 16777619); }
    return BigInt((h >>> 0) % 2147483647);
  }

  function truthy(v) {
    if (typeof v === 'bigint') return v !== 0n;
    if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
    return !!v;
  }

  class VM extends Interp {
    constructor(host, image) {
      super(host);
      this.image = image;
      this.stack = [];
      this.frames = [];
      this.steps = 0;
      this.maxSteps = 6000000;
    }
    tick() { if (++this.steps > this.maxSteps) throw new Trap('step limit exceeded'); }

    bin(op, a, b) {
      if (op === OP.ADD) return this.arith('+', a, b);
      if (op === OP.SUB) return this.arith('-', a, b);
      if (op === OP.MUL) return this.arith('*', a, b);
      if (op === OP.DIV) return this.arith('/', a, b);
      if (op === OP.MOD) return this.arith('%', a, b);
      const x = typeof a === 'bigint' ? a : BigInt(Math.trunc(a));
      const y = typeof b === 'bigint' ? b : BigInt(Math.trunc(b));
      const r = (c) => c ? 1n : 0n;
      switch (op) {
        case OP.EQ: return r(a === b);
        case OP.NE: return r(a !== b);
        case OP.LT: return r(x < y);
        case OP.LE: return r(x <= y);
        case OP.GT: return r(x > y);
        case OP.GE: return r(x >= y);
        case OP.BAND: return BigInt.asIntN(64, x & y);
        case OP.BOR: return BigInt.asIntN(64, x | y);
        case OP.BXOR: return BigInt.asIntN(64, x ^ y);
        case OP.SHL: return BigInt.asIntN(64, x << (y & 63n));
        case OP.SHR: return BigInt.asIntN(64, x >> (y & 63n));
        default: throw new Trap('bad binary opcode ' + op);
      }
    }

    resolve(name) {
      const frame = this.frames[this.frames.length - 1];
      const box = this.lookupBox(frame, name);
      if (box) return box.v;
      const st = this.statics.get(name);
      if (st) return st.value;
      if (name.startsWith('error:')) return hashErr(name.slice(6));
      if (this.types.has(name)) return { __type: name };
      const tag = this.tags.get(name);
      if (tag) return this.makeEnum(tag.owner, tag.id, []);
      throw new Trap('undefined name ' + name);
    }
    store(name, v) {
      const frame = this.frames[this.frames.length - 1];
      const box = this.lookupBox(frame, name);
      if (box) { box.v = v; return; }
      const st = this.statics.get(name);
      if (st) { st.value = v; return; }
      frame.scopes[frame.scopes.length - 1].set(name, { v });
    }

    location(loc) {
      if (loc.kind === 'name') {
        return { get: () => this.resolve(loc.name), set: (v) => this.store(loc.name, v) };
      }
      if (loc.kind === 'field') {
        return {
          get: () => this.loadField(loc.base, loc.name),
          set: (v) => this.storeField(loc.base, loc.name, v)
        };
      }
      if (loc.kind === 'index') {
        return {
          get: () => this.elemLoad(loc.base, Number(loc.idx)),
          set: (v) => this.elemStore(loc.base, Number(loc.idx), v)
        };
      }
      if (loc.kind === 'deref') {
        return { get: () => this.derefLoad(loc.ptr), set: (v) => this.derefStore(loc.ptr, v) };
      }
      throw new Trap('bad location');
    }

    runCleanups(frame, isError) {
      while (frame.cleanups.length) {
        const c = frame.cleanups.pop();
        if (c.errOnly && !isError) continue;
        const saveIp = frame.ip;
        frame.ip = c.addr;
        this.runUntilCleanupReturn(frame);
        frame.ip = saveIp;
      }
    }

    runUntilCleanupReturn(frame) {
      let guard = 0;
      while (guard++ < this.maxSteps) {
        const op = frame.dv.getUint8(frame.ip++);
        if (op === OP.CLEANUP_END) return;
        this.exec(frame, op);
      }
      throw new Trap('cleanup did not return');
    }

    call(index, args, receiver, methodName) {
      const fn = this.image.funcs[index];
      const frame = {
        code: fn.code, dv: fn.dv, ip: 0,
        scopes: [new Map()], cleanups: [], handlers: []
      };
      const params = fn.node.kids || [];
      let a = args;
      if (methodName && params.length && params[0].text === 'self') a = [receiver === null ? 0n : receiver, ...args];
      for (let i = 0; i < params.length; i++) frame.scopes[0].set(params[i].text, { v: i < a.length ? a[i] : 0n });
      this.frames.push(frame);
      try {
        return this.runFrame(frame);
      } catch (e) {
        if (e instanceof VMRaise) { this.err = e.code; return 0n; }
        throw e;
      } finally {
        this.frames.pop();
      }
    }

    callMethod(name, args, receiver) {
      let owner = null;
      if (receiver && typeof receiver === 'object' && receiver.__type) {
        owner = receiver.__type;
        receiver = null;
      } else if (typeof receiver === 'bigint') {
        owner = this.typeOf.get(Number(receiver)) || null;
      }
      if (owner) {
        const tag = this.tags.get(name);
        if (tag && tag.owner === owner) return this.makeEnum(owner, tag.id, args);
        const def = this.funcs.get(owner + '.' + name);
        if (def) {
          const idx = this.image.funcs.findIndex(f => f.name === owner + '.' + name);
          if (idx >= 0) {
            const v = this.call(idx, args, receiver, name);
            this.propCheck();
            return v;
          }
        }
      }
      throw new Trap('no method ' + name);
    }

    propCheck() {
      if (this.err !== 0n) {
        const c = this.err;
        this.err = 0n;
        throw new VMRaise(c);
      }
    }

    runFrame(frame) {
      while (true) {
        try {
          const op = frame.dv.getUint8(frame.ip++);
          this.tick();
          const st = this.stack;
          switch (op) {
            case OP.HALT: return st.length ? st[st.length - 1] : 0n;
            case OP.CONST: {
              const c = this.image.constants[frame.dv.getUint16(frame.ip, true)];
              st.push(c && typeof c === 'object' && '__str' in c ? this.intern(new TextEncoder().encode(c.__str)) : c);
              frame.ip += 2;
              break;
            }
            case OP.POP: st.pop(); break;
            case OP.DUP: st.push(st[st.length - 1]); break;
            case OP.SWAP: { const a = st.pop(), b = st.pop(); st.push(a); st.push(b); break; }
            case OP.RESOLVE: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; st.push(this.resolve(n)); break; }
            case OP.ERROR: { const c = st.pop(); st.push(hashErr(c.__err)); break; }
            case OP.LOAD: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; st.push(this.resolve(n)); break; }
            case OP.STORE: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; this.store(n, st.pop()); break; }
            case OP.LOAD_G: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; st.push(this.statics.get(n).value); break; }
            case OP.STORE_G: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; this.statics.get(n).value = st.pop(); break; }
            case OP.ADD: case OP.SUB: case OP.MUL: case OP.DIV: case OP.MOD:
            case OP.EQ: case OP.NE: case OP.LT: case OP.LE: case OP.GT: case OP.GE:
            case OP.BAND: case OP.BOR: case OP.BXOR: case OP.SHL: case OP.SHR: {
              const b = st.pop(), a = st.pop(); st.push(this.bin(op, a, b)); break;
            }
            case OP.NOT: st.push(truthy(st.pop()) ? 0n : 1n); break;
            case OP.NEG: { const v = st.pop(); st.push(typeof v === 'number' ? -v : this.arith('-', 0n, v)); break; }
            case OP.BNOT: st.push(BigInt.asIntN(64, ~BigInt(st.pop()))); break;
            case OP.JMP: frame.ip = frame.dv.getUint32(frame.ip, true); break;
            case OP.JZ: { const t = frame.dv.getUint32(frame.ip, true); frame.ip += 4; if (!truthy(st.pop())) frame.ip = t; break; }
            case OP.JNZ: { const t = frame.dv.getUint32(frame.ip, true); frame.ip += 4; if (truthy(st.pop())) frame.ip = t; break; }
            case OP.CALL: {
              const idx = frame.dv.getUint16(frame.ip, true); frame.ip += 2;
              const argc = frame.dv.getUint8(frame.ip++);
              const args = st.splice(st.length - argc, argc);
              const value = this.call(idx, args, null, null);
              this.propCheck();
              st.push(value);
              break;
            }
            case OP.INTR: {
              const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2;
              const argc = frame.dv.getUint8(frame.ip++);
              const args = st.splice(st.length - argc, argc);
              if (n === '$exit') throw new VMExit(Number(args[0]));
              st.push(this.intrinsic(n, args));
              break;
            }
            case OP.CALLM: {
              const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2;
              const argc = frame.dv.getUint8(frame.ip++);
              const args = st.splice(st.length - argc, argc);
              const receiver = st.pop();
              const value = this.callMethod(n, args, receiver);
              this.propCheck();
              st.push(value);
              break;
            }
            case OP.RET: return st.pop();
            case OP.ARRAY: {
              const n = frame.dv.getUint16(frame.ip, true); frame.ip += 2;
              const elems = st.splice(st.length - n, n);
              st.push(this.allocArray(elems));
              break;
            }
            case OP.IDX_GET: { const i = st.pop(), b = st.pop(); st.push(this.elemLoad(b, Number(i))); break; }
            case OP.IDX_SET: { const v = st.pop(), i = st.pop(), b = st.pop(); this.elemStore(b, Number(i), v); break; }
            case OP.VIEW: { const hi = st.pop(), lo = st.pop(), b = st.pop(); st.push(this.makeView(b, Number(lo), Number(hi))); break; }
            case OP.FIELD: {
              const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2;
              const b = st.pop();
              st.push(n === 'len' ? BigInt(this.lenOf(b)) : this.loadField(b, n));
              break;
            }
            case OP.FIELD_SET: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; const v = st.pop(), b = st.pop(); this.storeField(b, n, v); break; }
            case OP.STRUCT: {
              const t = this.image.constants[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2;
              const n = frame.dv.getUint16(frame.ip, true); frame.ip += 2;
              const vals = st.splice(st.length - n, n);
              const ty = this.types.get(t);
              if (!ty) throw new Trap('unknown type ' + t);
              const off = this.allocRecord(ty.name, Math.max(1, ty.fields.length));
              for (let i = 0; i < n; i++) {
                const f = ty.fields[i];
                if (f && (f.ty === 'f32' || f.ty === 'f64')) this.dv.setFloat64(off + i * 8, Number(vals[i]), true);
                else this.setWord(off + i * 8, vals[i]);
              }
              st.push(BigInt(off));
              break;
            }
            case OP.CAST: { const t = this.image.constants[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; st.push(this.castValue(st.pop(), t)); break; }
            case OP.RANGE: { const hi = st.pop(), lo = st.pop(); st.push({ __range: [Number(lo), Number(hi)] }); break; }
            case OP.ENUM: {
              const ti = frame.dv.getUint16(frame.ip, true); frame.ip += 2;
              const argc = frame.dv.getUint8(frame.ip++);
              const tag = this.image.tags[ti];
              const args = st.splice(st.length - argc, argc);
              st.push(this.makeEnum(tag.owner, tag.id, args));
              break;
            }
            case OP.TAG_EQ: {
              const ti = frame.dv.getUint16(frame.ip, true); frame.ip += 2;
              const tag = this.image.tags[ti];
              const v = st.pop();
              st.push(typeof v === 'bigint' && this.typeOf.get(Number(v)) === tag.owner && this.word(v) === BigInt(tag.id) ? 1n : 0n);
              break;
            }
            case OP.PAYLOAD: { const v = st.pop(); st.push(typeof v === 'bigint' ? this.word(Number(v) + 8) : 0n); break; }
            case OP.UNWRAP: { const v = st.pop(); if (v === 0n) throw new Trap('unwrap of none'); st.push(v); break; }
            case OP.LOC_NAME: st.push({ kind: 'name', name: this.image.names[frame.dv.getUint16(frame.ip, true)] }); frame.ip += 2; break;
            case OP.LOC_FIELD: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; st.push({ kind: 'field', base: st.pop(), name: n }); break; }
            case OP.LOC_INDEX: { const i = st.pop(), b = st.pop(); st.push({ kind: 'index', base: b, idx: i }); break; }
            case OP.LOC_DEREF: st.push({ kind: 'deref', ptr: st.pop() }); break;
            case OP.LOC_GET: { const loc = st.pop(); st.push(this.location(loc).get()); break; }
            case OP.LOC_STORE: { const v = st.pop(), loc = st.pop(); this.location(loc).set(v); break; }
            case OP.LOC_ADDR: {
              const loc = st.pop();
              const off = this.alloc(8);
              const box = this.location(loc);
              this.linked.set(off, box);
              st.push(BigInt(off));
              break;
            }
            case OP.APPLY: {
              const op = st.pop(), rhs = st.pop(), cur = st.pop();
              const map = { '+': OP.ADD, '-': OP.SUB, '*': OP.MUL, '/': OP.DIV, '%': OP.MOD, '&': OP.BAND, '|': OP.BOR, '^': OP.BXOR, '<<': OP.SHL, '>>': OP.SHR };
              st.push(this.bin(map[op] === undefined ? OP.ADD : map[op], cur, rhs));
              break;
            }
            case OP.PUSH_HANDLER: {
              const addr = frame.dv.getUint32(frame.ip, true); frame.ip += 4;
              const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2;
              frame.handlers.push({ addr, name: n });
              break;
            }
            case OP.POP_HANDLER: frame.handlers.pop(); break;
            case OP.RAISE: throw new VMRaise(st.pop());
            case OP.ITER_INIT: { const it = st.pop(); st.push({ it, idx: 0, len: it && it.__range ? it.__range[1] - it.__range[0] : this.lenOf(it) }); break; }
            case OP.ITER_NEXT: {
              const state = st.pop();
              if (state.idx >= state.len) { st.push(0n); break; }
              const i = state.idx++;
              let value;
              if (state.it && state.it.__range) value = BigInt(state.it.__range[0] + i);
              else value = this.elemLoad(state.it, i);
              const index = state.it && state.it.__range ? value : BigInt(i);
              st.push(value, index, 1n);
              break;
            }
            case OP.SAVE: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; frame.scopes[frame.scopes.length - 1].set(n, { v: st.pop() }); break; }
            case OP.LOAD_TEMP: { const n = this.image.names[frame.dv.getUint16(frame.ip, true)]; frame.ip += 2; st.push(this.resolve(n)); break; }
            default: throw new Trap('unknown opcode 0x' + op.toString(16));
          }
        } catch (e) {
          if (e instanceof VMReturn) {
            this.runCleanups(frame, false);
            return e.v;
          }
          if (e instanceof VMRaise) {
            this.runCleanups(frame, true);
            const h = frame.handlers.pop();
            if (h) {
              frame.scopes.push(new Map([[h.name, { v: e.code }]]));
              frame.ip = h.addr;
              continue;
            }
            this.err = e.code;
            return 0n;
          }
          if (e instanceof VMExit) throw e;
          throw e;
        }
      }
    }

    mainIndex() { return this.image.main; }

    run() {
      this.buildProgramFromImage();
      let v;
      try {
        v = this.call(this.image.main, [], null, null);
      } catch (e) {
        if (e instanceof VMExit) return e.code;
        throw e;
      }
      if (this.err !== 0n) throw new Trap('program ended with error ' + this.err);
      return Number(v);
    }

    buildProgramFromImage() {
      for (const d of this.image.decls || []) this.registerDecl(d);
      for (const f of this.image.funcs) this.registerDecl(f.node);
      for (const d of this.image.decls || []) {
        if (d.k === 'StaticDecl') this.statics.set(d.text, { value: 0n });
      }
      const frame = this.newFrame();
      for (const d of this.image.decls || []) {
        if (d.k === 'StaticDecl') {
          const cell = this.statics.get(d.text);
          cell.value = d.b ? this.evalExpr(d.b, frame) : 0n;
        }
      }
    }
  }

  async function compile(source, host) {
    const prog = await S.prepare(source, host);
    const compiler = new Compiler(prog);
    const image = compiler.compile();
    image.decls = prog.kids;
    const bytes = [];
    for (const f of image.funcs) for (const b of f.code) bytes.push(b);
    image.binary = new Uint8Array(bytes);
    return image;
  }

  async function run(source, host) {
    const image = await compile(source, host);
    const vm = new VM(host, image);
    return vm.run();
  }

  const api = { OP, Buf, Compiler, VM, compile, run, Unsupported };
  if (typeof window !== 'undefined') window.SolidifyVM = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
