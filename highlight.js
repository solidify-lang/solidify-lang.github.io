(function () {
  'use strict';
  const KEYWORDS = new Set(['export','extern','func','let','mut','if','else','while','do','for','in',
    'loop','break','continue','return','match','otherwise','type','enum','class','interface','impl',
    'errors','static','macro','quote','unquote','use','as','and','or','not','raise','rescue','after',
    'after_err','self','const','true','false','none','any','void']);
  const TYPES = new Set(['int','uint','u8','u16','u32','u64','u128','usize','i8','i16','i32','i64',
    'i128','isize','f32','f64','bool','byte','str']);
  const OPERATORS = new Set(['+','-','*','/','%','==','!=','<','<=','>','>=','&&','||','&','|','^','~',
    '<<','>>','=','+=','-=','*=','/=','%=','&=','|=','^=','<<=','>>=','->','=>','..','!!','?:','?']);

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function tokenize(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { out.push(['p', '\n']); i++; continue; }
      if (/\s/.test(c)) { out.push(['p', c]); i++; continue; }
      if (c === '#') {
        let j = i; while (j < src.length && src[j] !== '\n') j++;
        out.push(['c', src.slice(i, j)]); i = j; continue;
      }
      if (c === '/' && src[i + 1] === '*') {
        let j = i + 2, depth = 1;
        while (j < src.length && depth > 0) {
          if (src[j] === '/' && src[j + 1] === '*') { depth++; j += 2; }
          else if (src[j] === '*' && src[j + 1] === '/') { depth--; j += 2; }
          else j++;
        }
        out.push(['c', src.slice(i, j)]); i = j; continue;
      }
      if (c === '"') {
        let j = i + 1;
        while (j < src.length && src[j] !== '"') { if (src[j] === '\\') j++; j++; }
        if (j < src.length) j++;
        out.push(['s', src.slice(i, j)]); i = j; continue;
      }
      if (c === "'") {
        let j = i + 1;
        while (j < src.length && src[j] !== "'") { if (src[j] === '\\') j++; j++; }
        if (j < src.length) j++;
        out.push(['s', src.slice(i, j)]); i = j; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        let j = i;
        if (c === '0' && /[xXbBoO]/.test(src[i + 1] || '')) {
          j += 2; while (j < src.length && /[0-9a-fA-F_]/.test(src[j])) j++;
        } else {
          while (j < src.length && /[0-9_]/.test(src[j])) j++;
          if (src[j] === '.' && /[0-9]/.test(src[j + 1] || '')) {
            j++; while (j < src.length && /[0-9_]/.test(src[j])) j++;
          }
          if ((src[j] === 'e' || src[j] === 'E') && /[0-9+-]/.test(src[j + 1] || '')) {
            j++; if (/[+-]/.test(src[j])) j++;
            while (j < src.length && /[0-9]/.test(src[j])) j++;
          }
        }
        out.push(['n', src.slice(i, j)]); i = j; continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        let j = i;
        while (j < src.length && /[A-Za-z0-9_$]/.test(src[j])) j++;
        const word = src.slice(i, j);
        let k = 'v';
        if (word.startsWith('$')) k = 'i';
        else if (KEYWORDS.has(word)) k = 'k';
        else if (TYPES.has(word)) k = 't';
        else if (/^[A-Z]/.test(word)) k = 'g';
        else if (src[j] === '(') k = 'f';
        out.push([k, word]); i = j; continue;
      }
      let matched = null;
      for (const op of ['<<=','>>=','...','==','!=','<=','>=','&&','||','<<','>>','+=','-=','*=','/=','%=','&=','|=','^=','->','=>','..','!!','?:']) {
        if (src.startsWith(op, i)) { matched = op; break; }
      }
      if (matched) { out.push(['o', matched]); i += matched.length; continue; }
      if (OPERATORS.has(c)) { out.push(['o', c]); i++; continue; }
      out.push(['p', c]); i++;
    }
    return out;
  }

  function highlight(src) {
    return tokenize(src).map(([k, v]) => '<span class="h-' + k + '">' + esc(v) + '</span>').join('');
  }

  const api = { highlight, tokenize, KEYWORDS, TYPES, OPERATORS };
  if (typeof window !== 'undefined') window.SolidifyHighlight = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
