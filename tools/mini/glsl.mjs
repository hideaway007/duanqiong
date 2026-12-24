// 压缩源码里的着色器文本：去注释、去多余空白。只动模板字符串里的 GLSL，按语法树定位，不碰别的字符串。
import { parseAst } from 'rolldown/parseAst';
const LOOK = /\b(vec[234]|mat[34]|float|uniform|varying|attribute|gl_\w+|precision|sampler2D|void main)\b|#include </, HTML = /<\/?(div|b|span|button|p|small|li|h2|svg|i)[ >]/;
// cont：这一段接在一行 # 指令的后面（中间隔着插值），第一行仍属于那条指令，后面必须换行
export function squeeze(s, tight = true, cont = false) {
  const lead = /^\s*/.exec(s)[0], core0 = s.slice(lead.length), trail = /\s*$/.exec(core0)[0], edge = (w) => (w.includes('\n') ? '\n' : w ? ' ' : '');
  const L = core0.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean); let o = '', hash = true, first = cont && !lead.includes('\n');
  for (let l of L) { const h = first || l[0] === '#'; first = false; if (!h && tight) l = l.replace(/ ?([;,(){}=*\/<>?:!&|[\]]) ?/g, '$1').replace(/(?<![+\-]) ?([+\-]) ?(?![+\- ])/g, '$1'); o += (o ? (h || hash ? '\n' : ' ') : '') + l; hash = h; }
  if (!o) return edge(s); return edge(lead) + (tight ? o.replace(/([;{},]) /g, '$1') : o) + edge(trail);
}
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
export function shrinkGLSL(code, tight) {
  const cuts = []; const walk = (n) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(walk); return; } if (n.type === 'TemplateLiteral') { const t = n.quasis.map((q) => q.value.cooked).join(' '); if (LOOK.test(t) && !HTML.test(t)) { let acc = ''; for (const q of n.quasis) { cuts.push([q.start, q.end, q.value, /^\s*#/.test(acc.slice(acc.lastIndexOf('\n') + 1))]); acc += q.value.cooked + '0'; } } } for (const k in n) if (k !== 'loc' && k !== 'range') walk(n[k]); };
  walk(parseAst(code, { lang: 'js' })); let out = code; for (const [a, b, v, ct] of cuts.sort((x, y) => y[0] - x[0])) { const raw = code.slice(a, b), i = raw.indexOf(v.raw); if (i < 0) throw new Error('模板位置对不上 ' + raw.slice(0, 60)); out = out.slice(0, a + i) + esc(squeeze(v.cooked, tight, ct)) + out.slice(a + i + v.raw.length); } return out;
}
