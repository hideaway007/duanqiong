// 东京地图的紧凑格式。真实数据：大楼、道路、铁路、水面、绿地；矮民宅只存每个街区有多少栋、多高，载入时沿街排出来（见 infill）。
import { RC, ctx } from './rc.js';

export const QP = 2.5, WS = 1.14, AN = 32, CELL = 120; // 大楼位置精度（米）、长宽和高度的级差、角度份数、矮房统计格子（米）
export const lg = (v) => Math.max(0, Math.round(Math.log(v / 2.4) / Math.log(WS))), ug = (k) => 2.4 * WS ** k;
// 黑白图：每个像素按周围 10 个已知像素来猜
function mono(c, W, H, A) { const P = ctx(1024), o = A || new Uint8Array(W * H), g = (x, y) => (x < 0 || y < 0 || x >= W ? 0 : o[y * W + x]); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = g(x - 1, y) | g(x - 2, y) << 1 | g(x - 3, y) << 2 | g(x - 2, y - 1) << 3 | g(x - 1, y - 1) << 4 | g(x, y - 1) << 5 | g(x + 1, y - 1) << 6 | g(x + 2, y - 1) << 7 | g(x, y - 2) << 8 | g(x + 1, y - 2) << 9; o[y * W + x] = c.bit(P, k, o[y * W + x]); } return o; }
// 折线：街道大多和附近的街道平行或垂直，所以每一段先沿「猜的方向」记走多远，再记偏了多少
function lines(c, L, meta) {
  const n = c.num(ctx(120), 0, L?.length), Pn = ctx(960), Pm = ctx(256 * 8), Pa = ctx(121 * 4), Pf = ctx(16), Pl = ctx(121 * 6), Pr = ctx(121 * 24), out = []; let X = 0, Z = 0, pm = 0, bx = 1, bz = 0, pl = 40;
  // 保留原始整数方向。单位化后再算斜率会使半格舍入在 Safari 和 V8 上相差一米。
  const seg = (first, a, b) => {
    let u = bx, v = bz;
    if (first && c.bit(Pf, 0, Math.abs(a * bx + b * bz) < Math.abs(b * bx - a * bz))) { u = -bz; v = bx; }
    const h = Math.abs(u) >= Math.abs(v), base = h ? u : v, side = h ? v : u, sign = first ? 1 : Math.sign(base);
    const m = sign * c.int(Pl, first ? 0 : 121, sign * (h ? a : b)), q = Math.min(7, 32 - Math.clz32(Math.abs(m)));
    const d = Math.abs(base), e = Math.floor((2 * m * side * Math.sign(base) + d) / (2 * d));
    const r = c.int(Pr, (q + (first ? 0 : 8)) * 121, (h ? b : a) - e);
    return h ? [m, e + r] : [e + r, m];
  };
  for (let i = 0; i < n; i++) { const s = L?.[i], m = c.tree(Pm, (pm & 7) * 256, 8, s?.m), N = c.num(Pn, (m & 7) * 120, s && s.p.length / 2 - 2) + 2, p = []; const near = pm === m ? 0 : 242; pm = m; X += c.int(Pa, near, s ? s.p[0] - X : 0); Z += c.int(Pa, near + 121, s ? s.p[1] - Z : 0); p.push(X, Z); for (let j = 1; j < N; j++) { const [dx, dz] = seg(j === 1, s ? s.p[j * 2] - X : 0, s ? s.p[j * 2 + 1] - Z : 0); bx = dx || (dz ? 0 : 1); bz = dz; X += dx; Z += dz; p.push(X, Z); } out.push({ m, p }); }
  return out;
}
// 点集：反复对半切，只记每一半有几个点。不需要记顺序，密的地方自然省
function points(c, W, H, L) {
  const P = ctx(64 * 64), Pb = ctx(121), out = [];
  const go = (x, y, w, h, n, S) => { if (!n) return; if (w === 1 && h === 1) { for (let i = 0; i < n; i++) out.push(S ? S[i] : { x, y }); return; } const v = w >= h, t = v ? w >> 1 : h >> 1, A = S?.filter((s) => (v ? s.x < x + t : s.y < y + t)); let k; if (n < 32) { const nb = 32 - Math.clz32(n); let m = 1; k = 0; for (let b = nb - 1; b >= 0; b--) { const e = c.bit(P, n * 64 + m, A ? A.length >> b & 1 : 0); m = m * 2 + e; k = k * 2 + e; } } else { const h2 = Math.round(n * (v ? t / w : t / h)); k = h2 + c.int(Pb, 0, A ? A.length - h2 : 0); }
    const B = S && S.filter((s) => !(v ? s.x < x + t : s.y < y + t)); if (v) { go(x, y, t, h, k, A); go(x + t, y, w - t, h, n - k, B); } else { go(x, y, w, t, k, A); go(x, y + t, w, h - t, n - k, B); } };
  const n = c.num(ctx(120), 0, L?.length); go(0, 0, W, H, n, L); return out;
}
// D 为空时解码。D：{ head, wat, grn, far, roads, rails, big, cells }
export function pack(c, D) {
  const f = (v) => { const a = new Float64Array([v || 0]), u = new Uint32Array(a.buffer); u[0] = c.bits(16, u[0] >>> 16) * 65536 + c.bits(16, u[0] & 65535); u[1] = c.bits(16, u[1] >>> 16) * 65536 + c.bits(16, u[1] & 65535); return a[0]; }, h = D?.head || {}, H = {}; for (const k of ['HX', 'HZ', 'lat0', 'FH']) H[k] = f(h[k]); for (const k of ['RW', 'RH', 'FX']) H[k] = c.bits(12, h[k] - 1) + 1; const o = { head: H };
  o.wat = mono(c, H.RW, H.RH, D?.wat); o.grn = mono(c, H.RW >> 1, H.RH >> 1, D?.grn); o.far = mono(c, H.FX, H.FX, D?.far); o.roads = lines(c, D?.roads); o.rails = lines(c, D?.rails);
  const W = Math.ceil(2 * H.HX / QP), Z = Math.ceil(2 * H.HZ / QP), B = points(c, W, Z, D?.big), Ph = ctx(64 * 8), Pw = ctx(64 * 32), Pd = ctx(64 * 64), Pr = ctx(32 * 2), Pm = ctx(4), Px = ctx(256 * 2), Pg = ctx(1024); let pr = 0, ph = 12, lr = 0;
  // 仅依赖上一栋楼的整数朝向，避免街道斜率或三角函数的差异改变后续解码上下文。
  o.big = B.map((b) => { const q = { x: b.x, y: b.y }; q.h = c.tree(Ph, Math.min(7, Math.max(0, ph - 12 >> 1)) * 64, 6, b.h); q.w = c.tree(Pw, Math.min(31, q.h >> 1) * 64, 6, b.w); q.d = c.tree(Pd, q.w * 64, 6, b.d); { const e = c.tree(Pr, lr ? 32 : 0, 5, ((b.r ?? 0) - pr + AN) % AN); lr = e; q.r = (pr + e) % AN; } pr = q.r; ph = q.h;
    if (c.bit(Pm, q.w + q.d > 50 ? 1 : 0, b.mask)) { const m = b.mask, nx = c.tree(Px, 0, 4, m && m.nx - 1) + 1, nz = c.tree(Px, 16, 4, m && m.nz - 1) + 1, rows = []; for (let j = 0; j < nz; j++) { let t = 0; const u = rows[j - 1] ?? 0, u2 = rows[j - 2] ?? 0; for (let i = 0; i < nx; i++) t |= c.bit(Pg, (t >> i - 1 & 1 && i ? 1 : 0) | (i > 1 ? t >> i - 2 & 1 : 0) << 1 | (u >> i & 1) << 2 | (i ? u >> i - 1 & 1 : 0) << 3 | (u >> i + 1 & 1) << 4 | (u2 >> i & 1) << 5 | (i ? 0 : 1) << 6 | (j ? 0 : 1) << 7 | (i === nx - 1 ? 1 : 0) << 8 | (j === nz - 1 ? 1 : 0) << 9, m ? m.rows[j] >> i & 1 : 0) << i; rows.push(t); } q.mask = { nx, nz, rows }; } return q; });
  // 矮房：每格的栋数和平均高度，参考左边和上边的格子
  const cx = Math.ceil(2 * H.HX / CELL), cz = Math.ceil(2 * H.HZ / CELL), N = D?.cells.n, A = D?.cells.h, n = new Uint8Array(cx * cz), a = new Uint8Array(cx * cz), Pc = ctx(121 * 8), Pa = ctx(16 * 16); for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) { const k = j * cx + i, l = i ? n[k - 1] : 0, u = j ? n[k - cx] : 0, g = l + u + 1 >> 1; n[k] = g + c.int(Pc, Math.min(7, g >> 1) * 121, N ? N[k] - g : 0); if (n[k]) a[k] = c.tree(Pa, (i ? a[k - 1] : 7) * 16, 4, A?.[k]); } o.cells = { cx, cz, n, h: a };
  return o;
}
// 矮民宅：沿着每条街两侧一栋挨一栋地排，再往街区里退两排；避开水面、绿地、街道和大楼，每格排够统计的栋数为止。
// 返回 { x, z, w, d, r, h } 几个数组。每次结果都一样
export function infill(o) {
  const { HX, HZ, RW, RH } = o.head, C = 3, W = Math.ceil(2 * HX / C), Z = Math.ceil(2 * HZ / C), occ = new Uint8Array(W * Z), { cx, cz } = o.cells, left = Int16Array.from(o.cells.n), hh = o.cells.h, R = { x: [], z: [], w: [], d: [], r: [], h: [] }; let s = 7; const rnd = () => (s = Math.imul(s, 48271) % 2147483647, (s < 0 ? s += 2147483647 : s) / 2147483647);
  const gw = RW >> 1, gh = RH >> 1; for (let j = 0; j < Z; j++) { const v = (j + 0.5) * C / (2 * HZ), a = Math.min(RH - 1, v * RH | 0) * RW, b = Math.min(gh - 1, v * gh | 0) * gw; for (let i = 0; i < W; i++) { const u = (i + 0.5) * C / (2 * HX); if (o.wat[a + Math.min(RW - 1, u * RW | 0)] || o.grn[b + Math.min(gw - 1, u * gw | 0)]) occ[j * W + i] = 1; } }
  const fill = (x, z, c, s, w, d) => { const n = Math.ceil(w / 2.4), m = Math.ceil(d / 2.4); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (i / n - 0.5) * w, b = (j / m - 0.5) * d, X = (x + a * c - b * s + HX) / C | 0, Y = (z + a * s + b * c + HZ) / C | 0; if (X >= 0 && Y >= 0 && X < W && Y < Z) occ[Y * W + X] = 1; } };
  const wide = (m) => { const w = m & 7; return w === 1 ? 4.6 : w === 2 ? 9 : w === 3 ? 16 : w === 4 ? 20 + (m >> 5) * 5 : 10; }, S = [];
  for (const [L, rail] of [[o.roads, 0], [o.rails, 1]]) for (const r of L) { const w = rail ? 9 : wide(r.m); for (let i = 2; i < r.p.length; i += 2) { const x = r.p[i - 2], z = r.p[i - 1], dx = r.p[i] - x, dz = r.p[i + 1] - z, l = Math.hypot(dx, dz); if (l < 1) continue; fill(x + dx / 2, z + dz / 2, dx / l, dz / l, l, w * 0.8); if (!rail && (r.m & 7) < 5 && l > 7) S.push([x, z, dx / l, dz / l, l, w / 2]); } }
  for (const b of o.big) { const t = b.r / AN * Math.PI / 2; fill((b.x + 0.5) * QP - HX, (b.y + 0.5) * QP - HZ, Math.cos(t), Math.sin(t), ug(b.w) + 1, ug(b.d) + 1); }
  for (let row = 0; row < 4; row++) for (const [x, z, c, s2, l, hw] of S) for (const e of [1, -1]) { let a = rnd() * 2; while (a < l - 4) { const w = 6.5 + rnd() * 5.5, d = 7 + rnd() * 5, u = a + w / 2, off = e * (hw + 1.4 + d / 2 + row * 11.5); a += w + 0.7 + (rnd() < 0.08 ? 5 : 0); const X = x + c * u - s2 * off, Y = z + s2 * u + c * off, k = Math.floor((Y + HZ) / CELL) * cx + Math.floor((X + HX) / CELL); if (Math.abs(X) > HX - 6 || Math.abs(Y) > HZ - 6 || left[k] <= 0) continue; let ok = true; for (let i = -1; ok && i <= 1; i++) for (let j = -1; j <= 1; j++) { const p = i * w * 0.42, q = j * d * 0.42; if (occ[((Y + p * s2 + q * c + HZ) / C | 0) * W + ((X + p * c - q * s2 + HX) / C | 0)]) { ok = false; break; } } if (!ok) continue; left[k]--; fill(X, Y, c, s2, w * 0.86, d * 0.86); let t = Math.atan2(s2, c), sw = false; t %= Math.PI / 2; if (t < 0) { t += Math.PI / 2; sw = !sw; } if (Math.abs(Math.cos(t) * c + Math.sin(t) * s2) < 0.5) sw = true; else sw = false; R.x.push(X); R.z.push(Y); R.w.push(sw ? d : w); R.d.push(sw ? w : d); R.r.push(t); R.h.push(Math.max(3.2, (hh[k] + 4) * (0.72 + rnd() * 0.56))); } }
  return R;
}
export const unpackCity = (buf) => pack(new RC(buf));
