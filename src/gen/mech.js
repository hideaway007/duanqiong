// 流霞和白鸢：把 mechs/ 里的零件生成出来、逐件减面，整理成一个网格。在后台线程里跑；遮蔽由主线程用显卡补上（ao.js）。
import { build as liu } from './mechs/liu.js';
import { build as bai } from './mechs/bai.js';
const MAKE = { liu, bai }, NEAR = 0.008, FAR = 0.024;
// 互相投下遮蔽的骨骼分组：手臂不会把影子永久印在躯干上，翼刃也不会
const GROUP = (n) => (/^w[123]/.test(n) ? n : /^(gun|gunB)$/.test(n) ? 'gun' : n === 'rifle' ? 'rifle' : /^(sh|el|ha|pad)/.test(n) ? 'arm' + n.slice(-1) : /^(th|kn|an)/.test(n) ? 'leg' + n.slice(-1) : /^skS/.test(n) ? n : 'torso');
export function buildMech(id, MS) {
  const B = MAKE[id](), J = B.rig.J, names = Object.keys(B.mats), groups = [], P = [], N = [], A = [], Q = [], O = [], I = [], F = []; let base = 0;
  for (const g of B.P) {
    const m = g.m, n = m.count, w = /^w[123]/.test(J[g.bone][0]), at = new Float32Array(n * 5), pos = Float32Array.from(m.p), G = GROUP(J[g.bone][0]); let gi = groups.indexOf(G); if (gi < 0) gi = groups.push(G) - 1; for (let i = 0; i < n; i++) at.set([m.n[i * 3], m.n[i * 3 + 1], m.n[i * 3 + 2], m.o[i], Math.min(1, Math.max(0, m.e[i]) / 0.25)], i * 5);
    const [r] = MS.simplifyWithAttributes(Uint32Array.from(m.i), pos, 3, at, 5, [0.06, 0.06, 0.06, 0.08, 0.045], null, 0, NEAR * (w ? 1.5 : 1), ['ErrorAbsolute', 'Prune']), [r1] = MS.simplifyWithAttributes(r, pos, 3, at, 5, [0.05, 0.05, 0.05, 0.05, 0.02], null, 0, w ? 0.030 : FAR, ['ErrorAbsolute', 'Prune']), keep = new Int32Array(n).fill(-1), tone = Math.round(Math.min(1, g.k * 0.5 * (0.965 + 0.07 * g.tone)) * 255);
    for (const x of r) { if (keep[x] < 0) { keep[x] = base++; P.push(pos[x * 3], pos[x * 3 + 1], pos[x * 3 + 2]); N.push(m.n[x * 3] * 127, m.n[x * 3 + 1] * 127, m.n[x * 3 + 2] * 127, 0); A.push(at[x * 5 + 4] * 255 + 0.5, 255, Math.min(1, g.glow / 8) * 255 + 0.5, tone); Q.push(g.bone, names.indexOf(g.mat), m.w ? m.w[x] * 255 + 0.5 : 0, gi); O.push(m.o[x] * 255); } I.push(keep[x]); } for (const x of r1) F.push(keep[x]);
  }
  const ix = new Uint32Array(I.length + F.length); ix.set(I); ix.set(F, I.length); return { head: { near: I.length, far: F.length, groups: groups.length, mats: names.map((n) => B.mats[n]) }, parts: { P: Float32Array.from(P), N: Int8Array.from(N), A: Uint8Array.from(A), Q: Uint8Array.from(Q), O: Uint8Array.from(O), ix } };
}
