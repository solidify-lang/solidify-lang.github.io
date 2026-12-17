(function () {
  'use strict';
  const S = window.SolidifyPlayground;
  const O = window.SolidifyVM.OP;

  class Unsupported extends Error {}

  function typeName(t) {
    if (!t) return '';
    if (t.k === 'Name' || t.k === 'TypeName' || t.k === 'TypeGeneric') return t.text;
    if (t.k === 'TypePtr') return '*' + typeName(t.a);
    if (t.k === 'TypeSlice' || t.k === 'TypeArray') return '[]' + typeName(t.a);
    if (t.k === 'TypeOpt' || t.k === 'TypeErr') return typeName(t.a);
    return '';
  }

  function walkNodes(node, fn) {
    if (!node || typeof node !== 'object') return;
    fn(node);
    walkNodes(node.a, fn); walkNodes(node.b, fn); walkNodes(node.c, fn);
    (node.kids || []).forEach(k => walkNodes(k, fn));
  }
  function containsCallTo(node, name) {
    let found = false;
    walkNodes(node, (n) => { if (n.k === 'Call' && n.a && n.a.text === name) found = true; });
    return found;
  }
  function countVar(node, name) {
    let c = 0;
    walkNodes(node, (n) => { if (n.k === 'Name' && n.text === name) c++; });
    return c;
  }
  function isPureArg(node) {
    if (!node) return false;
    switch (node.k) {
      case 'IntLit': case 'FloatLit': case 'BoolLit': case 'StrLit': case 'Name': return true;
      case 'Binary': return isPureArg(node.a) && isPureArg(node.b);
      case 'Unary': case 'Lift': return isPureArg(node.a);
      case 'Member': return isPureArg(node.a);
      default: return false;
    }
  }

  class Turbo {
    constructor(image, host) {
      this.image = image;
      this.host = host;
      this.out = '';
      this.funcSrc = [];
      this.funcIndex = new Map();
      this.envStack = [];
      this.inlineSet = new Set();
      this.inlineable = this.computeInlineable();
      this.build();
    }

    computeInlineable() {
      const map = new Map();
      if (!(typeof window !== 'undefined' && window.SolidifyTurboInline === true)) return map;
      for (const f of this.image.funcs) {
        const body = f.node.b;
        if (!body || body.k !== 'Block' || !body.kids || body.kids.length !== 1) continue;
        const st = body.kids[0];
        if (st.k !== 'ReturnStmt' || !st.a) continue;
        if (containsCallTo(st.a, f.name)) continue;
        const params = (f.node.kids || []).map(p => p.text);
        const uses = {};
        for (const p of params) uses[p] = countVar(st.a, p);
        map.set(f.name, { params, expr: st.a, uses });
      }
      return map;
    }

    build() {
      const img = this.image;
      for (let i = 0; i < img.funcs.length; i++) this.funcIndex.set(img.funcs[i].name, i);
      for (let i = 0; i < img.funcs.length; i++) {
        const f = img.funcs[i];
        const body = this.genBlock(f.node.b);
        const params = (f.node.kids || []).map(p => this.var(p.text)).join(',');
        this.funcSrc.push(`function f${i}(${params}){${body}return 0;}`);
      }
      const helpers = `
const H={
  write:(fd,t,n)=>{ t=t==null?'':String(t); if(fd===1n||fd===0||fd===1||fd===0)H.out+=t; return BigInt(t.length); },
  str:(p)=>H.mem[p]||'',
  int:(v)=>String(v),
  out:'',mem:{},arrs:new Map(),
  addr:(arr,i)=>{arr.__ptr=arr.__ptr||Math.floor(Math.random()*1e9);return arr.__ptr+i;},
  len:(a)=>Array.isArray(a)?a.length:(a&&a.len)||0,
  elem:(a,i)=>Array.isArray(a)?a[i]:0,
  set:(a,i,v)=>{if(Array.isArray(a))a[i]=v;return v;},
  view:(a,lo,hi)=>a.slice(lo,hi),
  bin:(op,a,b)=>{switch(op){case '+':return a+b;case '-':return a-b;case '*':return a*b;case '/':return Math.trunc(a/b);case '%':return a%b;case '==':return a===b?1:0;case '!=':return a!==b?1:0;case '<':return a<b?1:0;case '<=':return a<=b?1:0;case '>':return a>b?1:0;case '>=':return a>=b?1:0;case '&':return (a|0)&(b|0);case '|':return (a|0)|(b|0);case '^':return (a|0)^(b|0);case '<<':return (a|0)<<(b&31);case '>>':return (a|0)>>(b&31);}return 0;},
  cast:(v,t)=>{if(t==='u8')return v&255;if(t==='u16')return v&65535;if(t==='u32')return v>>>0;if(t==='bool')return v?1:0;return v;},
  err:0n,
  Q:class{
    constructor(n){this.n=n;this.a=new Float64Array(1<<n);this.a[0]=1;this.used=0;}
    bit(q,mask){return (q&mask)?1:0;}
    h(q){const m=1<<q;const s=this.a.length;for(let i=0;i<s;i++){if(i&m)continue;const j=i|m;const x=this.a[i],y=this.a[j];this.a[i]=(x+y)*0.7071067811865476;this.a[j]=(x-y)*0.7071067811865476;}}
    x(q){const m=1<<q;const s=this.a.length;for(let i=0;i<s;i++){if(i&m)continue;const j=i|m;const t=this.a[i];this.a[i]=this.a[j];this.a[j]=t;}}
    y(q){const m=1<<q;const s=this.a.length;for(let i=0;i<s;i++){if(i&m)continue;const j=i|m;const t=this.a[i];this.a[i]=-this.a[j];this.a[j]=t;}}
    z(q){const m=1<<q;for(let i=0;i<this.a.length;i++){if(i&m)this.a[i]=-this.a[i];}}
    cnot(c,t){const cm=1<<c,tm=1<<t;for(let i=0;i<this.a.length;i++){if(!(i&cm)||(i&tm))continue;const j=i|tm;const v=this.a[i];this.a[i]=this.a[j];this.a[j]=v;}}
    measure(q){const m=1<<q;let p=0;for(let i=0;i<this.a.length;i++){if(i&m)p+=this.a[i]*this.a[i];}const r=Math.random()<p?1:0;const scale=1/Math.sqrt(r?p:1-p);for(let i=0;i<this.a.length;i++){if(this.bit(i,m)===r)this.a[i]*=scale;else this.a[i]=0;}return r;}
    reset(q){const m=1<<q;for(let i=0;i<this.a.length;i++){if(i&m)this.a[i]=0;}let norm=0;for(let i=0;i<this.a.length;i++)norm+=this.a[i]*this.a[i];const s=1/Math.sqrt(norm);for(let i=0;i<this.a.length;i++)this.a[i]*=s;}
  },
  q:null,
  qalloc:(n)=>{H.q=new H.Q(n);return 0;},
  qh:(q)=>{H.q.h(q);return 0;},
  qx:(q)=>{H.q.x(q);return 0;},
  qy:(q)=>{H.q.y(q);return 0;},
  qz:(q)=>{H.q.z(q);return 0;},
  qcnot:(a,b)=>{H.q.cnot(a,b);return 0;},
  qmeasure:(q)=>H.q.measure(q),
  qreset:(q)=>{H.q.reset(q);return 0;},
  qstate:()=>Array.from(H.q.a).map(x=>x.toFixed(6)).join(' ')
};
`;
      const src = helpers + this.funcSrc.join('\n') + `\nreturn { H, main:f${img.main} };`;
      this.source = src;
      try {
        this.compiled = new Function(src)();
      } catch (e) {
        throw new Unsupported('JIT compile failed: ' + e.message);
      }
    }

    var(name) { return 'v_' + name.replace(/[^A-Za-z0-9_$]/g, '_'); }

    lit(v) {
      if (v && v.__str) return JSON.stringify(v.__str);
      if (v && v.__err) return JSON.stringify(v.__err);
      if (typeof v === 'bigint') {
        const n = Number(v);
        if (Number.isSafeInteger(n)) return String(n);
        return String(n);
      }
      if (typeof v === 'number') return String(v);
      return '0';
    }

    genBlock(node) {
      if (!node) return '';
      return (node.kids || []).map(s => this.genStmt(s)).join('\n');
    }

    genStmt(node) {
      if (!node) return '';
      switch (node.k) {
        case 'Block': return '{' + this.genBlock(node) + '}';
        case 'LetStmt': return `let ${this.var(node.text)}=${this.genExpr(node.b)};`;
        case 'StaticDecl': return `${this.var(node.text)}=${this.genExpr(node.b || { k: 'IntLit', num: 0n })};`;
        case 'ExprStmt': return `${this.genExpr(node.a)};`;
        case 'ReturnStmt': return `return ${node.a ? this.genExpr(node.a) : '0'};`;
        case 'AssignStmt': {
          const r = this.genExpr(node.b);
          if (node.a.k === 'Name') {
            if (node.text === '=') return `${this.var(node.a.text)}=${r};`;
            const op = node.text.slice(0, -1);
            const cur = this.var(node.a.text);
            if (op === '+') return `${cur}+=${r};`;
            if (op === '-') return `${cur}-=${r};`;
            if (op === '*') return `${cur}*=${r};`;
            if (op === '/') return `${cur}=Math.trunc(${cur}/${r});`;
            if (op === '%') return `${cur}%=${r};`;
            if (op === '&' || op === '|' || op === '^') return `${cur}=(${cur}|0)${op}(${r}|0);`;
            return `${cur}=H.bin(${JSON.stringify(op)},${cur},${r});`;
          }
          if (node.a.k === 'Index') return `H.set(${this.genExpr(node.a.a)},${this.genExpr(node.a.b)},${r});`;
          if (node.a.k === 'Member') return `${this.genExpr(node.a.a)}.${this.var(node.text)}=${r};`;
          return `${this.genExpr(node.a)}=${r};`;
        }
        case 'IfStmt': return `if(${this.genExpr(node.a)})${this.genStmt(node.b)}` + (node.c ? `else ${this.genStmt(node.c)}` : '');
        case 'WhileStmt': return `while(${this.genExpr(node.a)}){${this.genStmt(node.c)}${node.b ? this.genStmt(node.b) : ''}}`;
        case 'DoStmt': return `do{${this.genStmt(node.a)}}while(${this.genExpr(node.b)});`;
        case 'LoopStmt': return `while(true){${this.genStmt(node.a)}}`;
        case 'ForStmt': {
          const it = this.genExpr(node.a);
          const idx = this.var(node.text);
          const body = this.genStmt(node.b);
          if (node.c) {
            const val = this.var(node.c.text);
            return `{const _it=${it};if(Array.isArray(_it)){for(let ${idx}=0;${idx}<_it.length;${idx}++){const ${val}=_it[${idx}];${body}}}else{for(let ${idx}=_it.__lo;${idx}<_it.__hi;${idx}++){const ${val}=${idx};${body}}}}`;
          }
          return `{const _it=${it};if(Array.isArray(_it)){for(let ${idx}I=0;${idx}I<_it.length;${idx}I++){const ${idx}=_it[${idx}I];${body}}}else{for(let ${idx}=_it.__lo;${idx}<_it.__hi;${idx}++){${body}}}}`;
        }
        case 'BreakStmt': return 'break;';
        case 'ContinueStmt': return 'continue;';
        case 'MatchStmt': {
          const subj = this.var('_m' + (node.line || 0));
          let out = `const ${subj}=${this.genExpr(node.a)};`;
          for (const arm of node.kids) {
            let cond = 'true';
            if (arm.text !== 'otherwise') {
              if (arm.text[0] === '#') cond = `${subj}===${this.lit(arm.num)}`;
              else cond = `${subj}.tag===${JSON.stringify(arm.text)}`;
            }
            out += `if(${cond}){${arm.a ? `let ${this.var(arm.a.text)}=${subj}.payload||0;` : ''}${this.genStmt(arm.b)}}else `;
          }
          return '{' + out + '}';
        }
        case 'RaiseStmt': return `H.err=${this.genExpr(node.a)};return 0;`;
        case 'AfterStmt': return '';
        default: throw new Unsupported('statement ' + node.k);
      }
    }

    genExpr(node) {
      if (!node) return '0';
      switch (node.k) {
        case 'IntLit': case 'FloatLit': return this.lit(node.num);
        case 'BoolLit': return node.text === 'true' ? '1' : '0';
        case 'StrLit': return JSON.stringify(new TextDecoder().decode(node.bytes));
        case 'NoneLit': return '0';
        case 'Name': {
          if (node.text.startsWith('error.')) return '0';
          for (let i = this.envStack.length - 1; i >= 0; i--) {
            if (this.envStack[i].has(node.text)) return this.envStack[i].get(node.text);
          }
          if (this.funcIndex.has(node.text)) return `f${this.funcIndex.get(node.text)}`;
          return this.var(node.text);
        }
        case 'Binary':
          if (node.text === 'as') return `H.cast(${this.genExpr(node.a)},${JSON.stringify(typeName(node.b))})`;
          if (node.text === '..') return `{__lo:${this.genExpr(node.a)},__hi:${this.genExpr(node.b)}}`;
          if (node.text === 'and') return `(${this.genExpr(node.a)}?${this.genExpr(node.b)}:0)`;
          if (node.text === 'or') return `(${this.genExpr(node.a)}?1:${this.genExpr(node.b)})`;
          const op = node.text;
          const left = this.genExpr(node.a);
          const right = this.genExpr(node.b);
          if (op === '/') return `Math.trunc((${left})/(${right}))`;
          if (op === '%') return `((${left})%(${right}))`;
          const direct = {
            '+': '(', '-': '(', '*': '(', '/': '(', '%': '(',
            '==': '((', '!=': '((', '<': '((', '<=': '((', '>': '((', '>=': '((',
            '&': '((', '|': '((', '^': '((', '<<': '((', '>>': '(('
          }[op];
          if (direct === '(') return `(${left}${op}${right})`;
          if (direct === '((') {
            const cmp = op === '==' ? '===' : op === '!=' ? '!==' : op === '<' ? '<' : op === '<=' ? '<=' : op === '>' ? '>' : op === '>=' ? '>=' : op;
            if (op === '&' || op === '|' || op === '^') return `(((${left})|0)${op}((${right})|0))`;
            if (op === '<<' || op === '>>') return `(((${left})|0)${op}((${right})&31))`;
            return `((${left})${cmp}(${right})?1:0)`;
          }
          return `H.bin(${JSON.stringify(op)},${left},${right})`;
        case 'Unary':
          if (node.text === '-') return `(-${this.genExpr(node.a)})`;
          if (node.text === 'not') return `(${this.genExpr(node.a)}?0:1)`;
          if (node.text === '~') return `(~${this.genExpr(node.a)})`;
          return this.genExpr(node.a);
        case 'Lift': return this.genExpr(node.a);
        case 'Call': {
          const callee = node.a;
          const args = (node.b && node.b.kids) ? node.b.kids : [];
          const a = args.map(x => this.genExpr(x)).join(',');
          if (callee.k === 'Name' && callee.text.startsWith('$')) {
            const n = callee.text;
            if (n === '$print' || n === '$println') {
              const s = args[0] ? this.genExpr(args[0]) : "''";
              return `(H.out+=${s}${n === '$println' ? '+"\\n"' : ''},0)`;
            }
            if (n === '$write') {
              if (!args[1] || args[1].k !== 'StrLit') throw new Unsupported('$write with a non-literal buffer requires the bytecode VM');
              return `H.write(${args[0] ? this.genExpr(args[0]) : '1'},${args[1] ? this.genExpr(args[1]) : "''"},${args[2] ? this.genExpr(args[2]) : '0'})`;
            }
            if (n === '$exit') return `(function(){throw {exit:${a}}})()`;
            if (n === '$len') return `H.len(${a})`;
            if (n === '$add_wrap') return `((${args[0] ? this.genExpr(args[0]) : 0})|0)`;
            if (n === '$sub_wrap') return `((${args[0] ? this.genExpr(args[0]) : 0})-(${args[1] ? this.genExpr(args[1]) : 0})|0)`;
            if (n === '$mul_wrap') return `Math.imul(${args[0] ? this.genExpr(args[0]) : 0},${args[1] ? this.genExpr(args[1]) : 0})`;
            if (n === '$peek8') throw new Unsupported('$peek8 requires the bytecode VM');
            if (n === '$poke8' || n === '$poke32' || n === '$poke64' || n === '$peek32' || n === '$peek64' || n === '$alloc') throw new Unsupported(n + ' requires the bytecode VM');
            const qmap = { '$qalloc': 'qalloc', '$h': 'qh', '$x': 'qx', '$y': 'qy', '$z': 'qz', '$cnot': 'qcnot', '$measure': 'qmeasure', '$reset': 'qreset', '$qstate': 'qstate' };
            if (qmap[n.slice(1)] || qmap[n]) {
              const key = qmap[n] || qmap[n.slice(1)];
              return `H.${key}(${a})`;
            }
            return '0';
          }
          if (callee.k === 'Name') {
            const inl = this.inlineable.get(callee.text);
            if (inl && !this.inlineSet.has(callee.text) && args.length === inl.params.length) {
              let ok = true;
              for (let i = 0; i < args.length; i++) {
                const uses = inl.uses[inl.params[i]] || 0;
                if (uses !== 1 && !isPureArg(args[i])) { ok = false; break; }
                if (uses > 1 && !isPureArg(args[i])) { ok = false; break; }
              }
              if (ok) {
                const argStrs = args.map(x => this.genExpr(x));
                const env = new Map();
                inl.params.forEach((p, i) => env.set(p, '(' + argStrs[i] + ')'));
                this.inlineSet.add(callee.text);
                this.envStack.push(env);
                const out = this.genExpr(inl.expr);
                this.envStack.pop();
                this.inlineSet.delete(callee.text);
                return '(' + out + ')';
              }
            }
            return `f${this.funcIndex.get(callee.text)}(${a})`;
          }
          if (callee.k === 'Member') {
            const owner = this.findOwner(callee.a.text);
            if (owner) return `f${this.funcIndex.get(owner + '.' + callee.text)}(${this.genExpr(callee.a)},${a})`;
          }
          return '0';
        }
        case 'Member':
          if (node.text === 'len') return `(${this.genExpr(node.a)}).length`;
          return `(${this.genExpr(node.a)}).${this.var(node.text)}`;
        case 'Index':
          if (node.b && node.b.k === 'Binary' && node.b.text === '..') return `(${this.genExpr(node.a)}).slice(${this.genExpr(node.b.a)},${this.genExpr(node.b.b)})`;
          if (node.a && node.a.k === 'StrLit') return `((${this.genExpr(node.a)}).charCodeAt(${this.genExpr(node.b)})||0)`;
          return `(${this.genExpr(node.a)})[${this.genExpr(node.b)}]`;
        case 'ArrayLit': return `[${(node.kids || []).map(k => this.genExpr(k)).join(',')}]`;
        case 'StructLit': {
          const fields = (this.image.decls || []).find(d => d.text === node.text);
          const names = fields && fields.a && fields.a.kids ? fields.a.kids.map(f => f.text) : [];
          return `{${names.map(f => { const init = (node.kids || []).find(k => k.text === f); return `${this.var(f)}:${init ? this.genExpr(init.a) : '0'}`; }).join(',')}}`;
        }
        case 'Rescue': return `(${this.genExpr(node.a)})`;
        case 'Block': return `(function(){${this.genBlock(node)}})()`;
        default: throw new Unsupported('expression ' + node.k);
      }
    }

    findOwner(name) {
      for (const key of this.funcIndex.keys()) if (key.startsWith(name + '.')) return name;
      return null;
    }

    run() {
      const { H, main } = this.compiled;
      try {
        return Number(main());
      } catch (e) {
        if (e && typeof e === 'object' && 'exit' in e) return e.exit;
        throw e;
      }
    }
  }

  async function compileInternal(source, host) {
    const image = await S.prepare(source, host).then(prog => {
      const Compiler = window.SolidifyVM.Compiler;
      const c = new Compiler(prog);
      const img = c.compile();
      img.decls = prog.kids;
      return img;
    });
    return new Turbo(image, host);
  }

  const cache = new Map();
  async function compile(source, host) {
    if (cache.has(source)) {
      const t = cache.get(source);
      t.host = host;
      t.compiled.H.out = '';
      return t;
    }
    const t = await compileInternal(source, host);
    cache.set(source, t);
    return t;
  }

  async function run(source, host, opts) {
    const turbo = opts && opts.cache ? await compile(source, host) : await compileInternal(source, host);
    const value = turbo.run();
    host.writeStdout(turbo.compiled.H.out);
    return value;
  }

  const api = { Turbo, run, compile, Unsupported };
  if (typeof window !== 'undefined') window.SolidifyTurbo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
