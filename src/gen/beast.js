// 用距离场捏出巨兽：肌肉、甲壳、尖角都是平滑相接的基本形体，再转成网格、减面、按骨骼算权重。游戏载入时在后台线程里现算，不存模型。
// 坐标约定与机体相同：朝向 +Z，左侧 +X，脚底 y=0；单位随意，游戏里再放大。

const hyp = Math.hypot, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = (a) => { const l = hyp(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const h3 = (x, y, z, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177) + Math.imul(s, 974711); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y, z, s) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), c = (a, b, d) => h3(i + a, j + b, k + d, s); return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w); };
// 胞状纹理：返回第二近与最近的距离差，边缘为 0
const cell = (x, y, z, s) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9; for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const X = i + p, Y = j + q, Z = k + r, d = hyp(X + 0.15 + 0.7 * h3(X, Y, Z, s) - x, Y + 0.15 + 0.7 * h3(X, Y, Z, s + 1) - y, Z + 0.15 + 0.7 * h3(X, Y, Z, s + 2) - z); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };

// ---------- 基本形体 ----------
class Shape {
  constructor() { this.P = []; this.C = []; this.J = []; this.seams = []; this.eyes = []; }
  joint(n, p, at) { if (n.endsWith('L')) { const q = p.endsWith('L') ? p.slice(0, -1) + 'R' : p; this.J.push([n, p, at], [n.slice(0, -1) + 'R', q, [-at[0], at[1], at[2]]]); } else this.J.push([n, p, at]); return this; }
  // 有左右之分的骨骼自动镜像；中线骨骼上偏离中线的形体也镜像
  put(bone, make, args, o) {
    const e = { k: 3, m: 0, ...o }, list = o?.cut ? this.C : this.P, one = (b, s) => { const f = make(...args.map((a) => (Array.isArray(a) ? [a[0] * s, a[1], a[2]] : a)), e, s); list.push({ f, b, k: e.k, m: e.m }); };
    one(bone, 1); if (bone.endsWith('L')) one(bone.slice(0, -1) + 'R', -1); else if (o?.both) one(bone, -1); return this;
  }
  rc(b, a, c, r1, r2, o) { return this.put(b, (a, c, r1, r2, e) => roundCone(a, c, r1, r2, e.flat, e.fk), [a, c, r1, r2], o); }
  chain(b, pts, o) { for (let i = 0; i + 1 < pts.length; i++) this.rc(Array.isArray(b) ? b[i] : b, pts[i].slice(0, 3), pts[i + 1].slice(0, 3), pts[i][3], pts[i + 1][3], o); return this; }
  el(b, c, r, o) { return this.put(b, (c, e, s) => ellipsoid(c, r, e.rx || 0, (e.ry || 0) * s, (e.rz || 0) * s), [c], o); }
  // 鳍片：根部 a→b，尖端 t，厚 w
  fin(b, a, c, t, w, o) { return this.put(b, (a, c, t) => finSdf(a, c, t, w), [a, c, t], o); }
  cut(kind, ...a) { const o = { ...(a.at(-1)?.constructor === Object ? a.pop() : {}), cut: true }; return this[kind](...a, o); }
  // 发光裂缝：沿折线，w 为宽度，g 为强度
  seam(pts, w, g = 1, both = true) { this.seams.push([pts, w, g]); if (both) this.seams.push([pts.map(([x, y, z]) => [-x, y, z]), w, g]); return this; }
}
function roundCone(a, b, r1, r2, flat, fk = 0.4) {
  const ba = sub(b, a), l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, n = flat && norm(flat);
  return (x, y, z) => {
    let px = x - a[0], py = y - a[1], pz = z - a[2], sc = 1; if (n) { const q = (px * n[0] + py * n[1] + pz * n[2]) * (1 / fk - 1); px += n[0] * q; py += n[1] * q; pz += n[2] * q; sc = 0.72; }
    const Y = px * ba[0] + py * ba[1] + pz * ba[2], Z = Y - l2, xx = px * l2 - ba[0] * Y, xy = py * l2 - ba[1] * Y, xz = pz * l2 - ba[2] * Y, x2 = xx * xx + xy * xy + xz * xz, y2 = Y * Y * l2, z2 = Z * Z * l2, k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(Z) * a2 * z2 > k) return (Math.sqrt(x2 + z2) * il2 - r2) * sc; if (Math.sign(Y) * a2 * y2 < k) return (Math.sqrt(x2 + y2) * il2 - r1) * sc; return ((Math.sqrt(x2 * a2 * il2) + Y * rr) * il2 - r1) * sc;
  };
}
function ellipsoid(c, r, rx, ry, rz) {
  const D = Math.PI / 180, cx = Math.cos(rx * D), sx = Math.sin(rx * D), cy = Math.cos(ry * D), sy = Math.sin(ry * D), cz = Math.cos(rz * D), sz = Math.sin(rz * D);
  return (x, y, z) => { let X = x - c[0], Y = y - c[1], Z = z - c[2], t; if (ry) { t = X * cy - Z * sy; Z = X * sy + Z * cy; X = t; } if (rx) { t = Y * cx + Z * sx; Z = -Y * sx + Z * cx; Y = t; } if (rz) { t = X * cz + Y * sz; Y = -X * sz + Y * cz; X = t; } const a = X / r[0], b = Y / r[1], d = Z / r[2], k0 = Math.sqrt(a * a + b * b + d * d), k1 = hyp(a / r[0], b / r[1], d / r[2]); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; };
}
// 三角薄片：到三角形的距离减去厚度，越靠近尖端越薄
function finSdf(a, b, c, w) {
  const ba = sub(b, a), cb = sub(c, b), ac = sub(a, c), n = cross(ba, ac), n1 = cross(ba, n), n2 = cross(cb, n), n3 = cross(ac, n), nn = dot(n, n), l1 = dot(ba, ba), l2 = dot(cb, cb), l3 = dot(ac, ac), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], up = sub(c, m), H = dot(up, up);
  const e = (v, l, x, y, z) => { let t = (v[0] * x + v[1] * y + v[2] * z) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; const p = v[0] * t - x, q = v[1] * t - y, r = v[2] * t - z; return p * p + q * q + r * r; };
  return (x, y, z) => { const ax = x - a[0], ay = y - a[1], az = z - a[2], bx = x - b[0], by = y - b[1], bz = z - b[2], cx = x - c[0], cy = y - c[1], cz = z - c[2], s = Math.sign(n1[0] * ax + n1[1] * ay + n1[2] * az) + Math.sign(n2[0] * bx + n2[1] * by + n2[2] * bz) + Math.sign(n3[0] * cx + n3[1] * cy + n3[2] * cz); let d; if (s < 2) d = Math.sqrt(Math.min(e(ba, l1, ax, ay, az), e(cb, l2, bx, by, bz), e(ac, l3, cx, cy, cz))); else { const q = n[0] * ax + n[1] * ay + n[2] * az; d = Math.sqrt(q * q / nn); } let t = ((x - m[0]) * up[0] + (y - m[1]) * up[1] + (z - m[2]) * up[2]) / H; t = t < 0 ? 0 : t > 1 ? 1 : t; return d - w * (1 - 0.78 * t); };
}

// ---------- 通用躯干：弓背、长臂、反关节腿、粗尾 ----------
function body(o = {}) {
  const S = new Shape(), { bulk = 1, arm = 1, tail = 1, leg = 1, hand = 1 } = o, B = bulk, A = arm;
  S.joint('hip', '', [0, 46, -10]).joint('spine', 'hip', [0, 58, -7]).joint('chest', 'spine', [0, 71, 3]).joint('neck', 'chest', [0, 80, 17]).joint('head', 'neck', [0, 80, 31]).joint('jaw', 'head', [0, 76, 33]);
  const sh = [20 * B, 75, 7], el = [31 * B + 2 * (A - 1), 75 - 25 * A, 5], ha = [29 * B, 75 - 48 * A, 20]; S.joint('shL', 'chest', sh).joint('elL', 'shL', el).joint('haL', 'elL', ha);
  const th = [11 * B, 45, -10], kn = [18 * B, 26, 5], an = [15.5 * B, 9, -7]; S.joint('thL', 'hip', th).joint('knL', 'thL', kn).joint('anL', 'knL', an);
  const T = [[0, 42, -24], [0, 34, -42 * tail], [0, 26, -60 * tail], [0, 19, -78 * tail], [0, 14, -95 * tail], [0, 12, -114 * tail]]; T.slice(0, 5).forEach((p, i) => S.joint('t' + (i + 1), i ? 't' + i : 'hip', p));
  // 躯干
  S.el('chest', [0, 70, 4], [19 * B, 15.5, 17], { k: 6 }).el('chest', [8.5 * B, 65, 15], [9.5 * B, 8.5, 7], { both: true, k: 3.2, rz: 14 }).el('chest', [0, 81, -1], [17 * B, 11, 15], { k: 6 });
  S.rc('spine', [0, 59, -4], [0, 48, -8], 14.5 * B, 13 * B, { k: 7 }).el('hip', [0, 44, -11], [15 * B, 11, 13.5], { k: 6 }); for (let i = 0; i < 4; i++) S.rc('spine', [2.6 * B, 60 - i * 4.6, 8 - i * 1.6], [8 * B, 59.4 - i * 4.6, 5.6 - i * 1.6], 3.4, 3, { both: true, k: 1.8 });
  for (let i = 0; i < 4; i++) S.chain('chest', [[15 * B, 73 - i * 4.2, -8 + i, 2.2], [18.6 * B, 69 - i * 4.4, 2, 2.1], [15 * B, 64.5 - i * 3.4, 11.5 - i * 1.6, 1.5]], { both: true, k: 1.7 });
  S.rc('neck', [0, 77, 11], [0, 80, 26], 12 * B, 8.6, { k: 6 }).rc('chest', [4, 85, 8], [18 * B, 80, 6], 8, 8.5, { both: true, k: 5 }).chain('neck', [[5.4, 72, 15, 2.6], [5, 73.4, 25, 2.2]], { both: true, k: 1.8 });
  // 手臂：上臂、前臂的肌束分开，关节处收细
  S.el('shL', [sh[0] + 2.5, 76, 6], [10.5 * B, 10.5, 11], { k: 4 }).rc('shL', [sh[0] + 3, 71, 7], [el[0] - 1, el[1] + 5, 7], 7.6 * B, 6, { k: 3 }).rc('shL', [sh[0] + 5, 70, 1], [el[0] + 0.5, el[1] + 4, 0.5], 6.4 * B, 5, { k: 2.4 });
  S.el('elL', [el[0], el[1], 4], [6.4 * B, 6.4, 6.8], { k: 3 }).rc('elL', [el[0] + 1.6, el[1] - 2, 7], [ha[0] + 2, ha[1] + 6, 17], 8.2 * B, 5.6, { k: 3 }).rc('elL', [el[0] - 3, el[1] - 3, 9], [ha[0] - 2, ha[1] + 6, 19.5], 6.2 * B, 4.4, { k: 2.2 }).rc('elL', [el[0] + 1, el[1] + 1, -1], [el[0] + 1.5, el[1] + 5, -9], 3.6, 0.7, { k: 2, m: 1 });
  S.el('haL', [ha[0], ha[1] - 1, 21], [6.4 * hand, 5, 7.2 * hand], { k: 2.6 }); for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 3.6 * hand, x = ha[0] + u, y = ha[1] - 3, sp = u * 0.32; S.chain('haL', [[x, y, 25, 2.5 * hand], [x + sp, y - 4.5 * hand, 29.5 + (1.5 - Math.abs(i - 1.5)) * 1.4, 2.1 * hand]], { k: 1.2 }).chain('haL', [[x + sp, y - 4 * hand, 29 + (1.5 - Math.abs(i - 1.5)) * 1.4, 1.9 * hand], [x + sp * 1.3, y - 10 * hand, 31.5, 1.2 * hand], [x + sp * 1.2, y - 15 * hand, 28.5, 0.15]], { k: 0.7, m: 1 }); }
  // 腿：反关节
  S.rc('thL', [th[0], 43, -9], [kn[0] - 0.5, kn[1] + 3, 3], 12 * B * leg, 7.6 * leg, { k: 5 }).el('thL', [th[0] + 5, 37, -3], [8 * B * leg, 11, 9.5], { k: 3, rx: -24 }).el('knL', [kn[0], kn[1] + 0.5, 5.5], [6 * leg, 6.6, 6.2], { k: 2.6 }).rc('knL', [kn[0], kn[1] - 1, 3], [an[0], an[1] + 3, -6], 7 * leg, 4.4 * leg, { k: 3 }).el('knL', [kn[0] + 0.4, kn[1] - 6, -2.5], [5.4 * leg, 8, 6], { k: 2.4, rx: 28 }).rc('knL', [an[0], an[1] + 4, -8], [an[0], an[1] + 9, -14], 2.6, 0.4, { k: 1.6, m: 1 });
  S.rc('anL', [an[0], 5.5, -7], [an[0] + 0.8, 4.4, 5], 5.6 * leg, 5 * leg, { k: 3 }); for (let i = 0; i < 3; i++) { const u = (i - 1) * 4.6, x = an[0] + 0.8 + u; S.chain('anL', [[x * 1, 4, 5, 3], [x + u * 0.34, 3, 12, 2.5]], { k: 1.6 }).chain('anL', [[x + u * 0.34, 3.2, 12, 2.1], [x + u * 0.46, 1.8, 17.5, 0.5]], { k: 0.8, m: 1 }); }
  // 尾巴
  const R = [11.5 * B, 9.2, 7, 5.2, 3.6, 0.9]; S.rc('hip', [0, 44, -14], T[0], 12 * B, R[0], { k: 5 }); for (let i = 0; i < 5; i++) S.rc('t' + (i + 1), T[i], T[i + 1], R[i], R[i + 1], { k: 4 });
  S.T = T; S.at = { sh, el, ha, th, kn, an }; return S;
}
// 背甲：沿脊柱层层叠压的硬壳
function carapace(S, { n = 7, w = 13, h = 5, from = 0, m = 2 } = {}) { const L = [['neck', 0, 88, 15, 34], ['chest', 0, 91, 6, 12], ['chest', 0, 90.5, -4, -10], ['chest', 0, 86, -13, -32], ['spine', 0, 77, -19, -48], ['spine', 0, 66.5, -22, -58], ['hip', 0, 56, -25, -48], ['t1', 0, 48, -34, -34], ['t2', 0, 39, -50, -26], ['t3', 0, 30.5, -68, -22]]; L.slice(from, from + n).forEach(([b, x, y, z, rx], i) => { const s = i < 5 ? 1 : 1 - (i - 4) * 0.13; S.el(b, [x, y - 2.6, z], [w * s, h, 8.6 * s], { rx, k: 0.7, m }).el(b, [x, y + 0.6, z - 2], [2.6, h * 0.86, 7 * s], { rx, k: 0.9, m }); }); return S; }
const teeth = (S, bone, L, up, o = {}) => { for (const [x, y, z, h] of L) S.rc(bone, [x, y, z], [x * 0.96, y + (up ? h : -h), z + 0.5], 0.85, 0.08, { k: 0.3, m: 1, both: x !== 0, ...o }); };

// ---------- 四头巨兽 ----------
const SPECIES = {
  // 裂角：矮壮，额头一根向前弯的巨刃，肩甲厚，低头冲撞
  horn() {
    const S = body({ bulk: 1.14, arm: 0.96, tail: 0.82, leg: 1.12, hand: 1.08 });
    S.el('head', [0, 81.5, 33], [9.4, 8, 10], { k: 4 }).rc('head', [0, 79.5, 39], [0, 77, 48], 7.4, 5, { k: 3, flat: [0, 1, 0], fk: 0.72 }).rc('head', [6.4, 81, 34], [7, 77.5, 42], 3.4, 2.4, { both: true, k: 2 }).chain('head', [[2.4, 86.5, 36, 2.6], [6.6, 83.6, 43, 1.7]], { both: true, k: 1.2, m: 2 });
    // 主角：扁而厚的刃，先抬起再向前刺
    S.chain('head', [[0, 85, 36, 5.4], [0, 93, 44, 4.6], [0, 101, 55, 3.4], [0, 106, 68, 1.9], [0, 107, 80, 0.15]], { k: 1.6, m: 1, flat: [1, 0, 0], fk: 0.5 }).fin('head', [0, 92, 40], [0, 101, 52], [0, 108, 45], 1.5, { k: 1.4, m: 1 }).chain('head', [[8, 84, 32, 3.2], [15, 87, 33, 2.4], [20, 92, 40, 1.4], [21, 95, 49, 0.12]], { both: true, k: 1.4, m: 1 });
    S.rc('jaw', [6, 73, 32], [3.6, 69.5, 46], 3.6, 2.6, { both: true, k: 2.4 }).rc('jaw', [0, 70.6, 35], [0, 68.6, 46], 4.2, 3, { k: 2.2 }).chain('jaw', [[5.4, 69.5, 45, 2], [7, 72, 51, 1.3], [6.4, 77, 54, 0.12]], { both: true, k: 0.9, m: 1 }); S.cut('el', 'head', [0, 73.6, 45], [5.4, 2, 8.4], { k: 1.2 });
    teeth(S, 'head', [[4.6, 74.6, 41, 2.6], [4.2, 74.2, 44, 2.8], [3.4, 73.8, 47.4, 2.8], [1.4, 73.6, 49.4, 2.4]], false); teeth(S, 'jaw', [[3.8, 71.4, 41, 2.2], [3.2, 71, 44.4, 2.4], [1.2, 70.6, 47, 2]], true);
    carapace(S, { n: 7, w: 16, h: 5.6 }); S.el('shL', [25, 82, 5], [11, 6, 12], { rz: -30, k: 0.8, m: 2 }).el('shL', [29.5, 76.5, 5], [9, 5.4, 10.5], { rz: -56, k: 0.8, m: 2 }).el('shL', [31.5, 70, 5], [7.4, 4.8, 9], { rz: -72, k: 0.8, m: 2 }).chain('shL', [[27, 87, 3, 3], [31, 94, 0, 1.9], [32, 100, -5, 0.12]], { k: 1, m: 1 });
    S.el('elL', [38.5, 44, 9], [4, 9.5, 7], { rz: 8, rx: -28, k: 0.8, m: 2 }).el('elL', [36.4, 33.5, 15], [3.8, 7, 6], { rz: 6, rx: -30, k: 0.8, m: 2 }).el('thL', [22.4, 39, -3], [4, 9, 8.4], { rz: 18, k: 0.9, m: 2 }).el('knL', [20.4, 27.5, 9.4], [5, 5.4, 3.4], { k: 0.8, m: 2 }); for (let i = 0; i < 4; i++) S.chain('t' + (i + 1), [[6 - i, 44 - i * 8, -33 - i * 14, 2], [10 - i * 1.4, 48 - i * 8, -37 - i * 14, 0.12]], { both: true, k: 1, m: 1 });
    for (const [x, y, z] of [[7.5, 82.2, 39.5], [8.2, 79.8, 38], [8.6, 82.4, 35.6]]) S.eyes.push([x, y, z, 1.15]);
    S.seam([[2, 64, 21], [4, 58, 13], [2, 50, 6]], 1.5, 1).seam([[14, 76, 16], [23, 66, 14], [30, 52, 11]], 1.2, 0.8).seam([[33, 46, 13], [31, 34, 22]], 1.1, 1).seam([[17, 38, 6], [19, 28, 10], [17, 16, -1]], 1.1, 0.6).seam([[5, 72, 27], [8, 74, 36]], 1, 1).seam([[0, 87, 41], [0, 97, 52], [0, 103, 66]], 0.9, 0.7, false); S.core = [0, 64, 20, 5]; return [S, 27000];
  },
  // 锯背：瘦长，鳄吻，整条背脊立着锯齿骨鳍
  saw() {
    const S = body({ bulk: 0.94, arm: 1.04, tail: 1.2, leg: 0.96, hand: 1.1 });
    S.el('head', [0, 81, 32], [7.6, 6.4, 9.4], { k: 4 }).chain('head', [[0, 79.6, 38, 5.8], [0, 77.6, 50, 4], [0, 77, 62, 3.4]], { k: 2.4, flat: [0, 1, 0], fk: 0.66 }).el('head', [2.2, 79.2, 62], [2.1, 1.9, 2.5], { both: true, k: 1.4 }).chain('head', [[3, 85.4, 32, 2.4], [5.6, 82.8, 40, 1.8], [3.4, 80, 50, 1]], { both: true, k: 1.1, m: 2 });
    S.chain('jaw', [[5, 73, 32, 3.2], [3.4, 70, 46, 2.3], [2.2, 69.6, 59, 1.8]], { both: true, k: 2 }).chain('jaw', [[0, 71, 34, 3.4], [0, 69.2, 48, 2.6], [0, 69.4, 59, 1.8]], { k: 1.8 }); S.cut('el', 'head', [0, 73.6, 50], [4, 1.7, 13], { k: 1 });
    teeth(S, 'head', [40, 43.6, 47.2, 50.8, 54.4, 58, 61.4].map((z, i) => [4.6 - i * 0.26, 75.2 - i * 0.05, z, 2.2 + (i % 2) * 1.3]), false); teeth(S, 'jaw', [42, 45.6, 49.2, 52.8, 56.4, 59.6].map((z, i) => [3.9 - i * 0.3, 71 - i * 0.05, z, 2 + (i % 2) * 1.2]), true);
    carapace(S, { n: 9, w: 9.5, h: 3.4 });
    // 骨鳍：背上三列，中间最高，一路排到尾尖
    const F = [['neck', 88, 20, 7, 9], ['chest', 92.4, 11, 12, 6], ['chest', 94, 2, 17, 3], ['chest', 92.5, -8, 21, -4], ['spine', 85, -17, 21, -11], ['spine', 74.5, -23, 18, -15], ['hip', 62, -26, 15, -14], ['t1', 52, -35, 13, -12], ['t2', 43, -50, 11, -11], ['t2', 38, -59, 9, -10], ['t3', 33, -70, 8, -9], ['t3', 28.6, -80, 6.6, -8], ['t4', 23.6, -92, 5.4, -7], ['t5', 18.4, -108, 4.4, -6]]; for (const [b, y, z, h, lean] of F) { const w = 3.2 + h * 0.24; S.fin(b, [0, y - 4, z + w], [0, y - 5 - w * 0.3, z - w], [0, y + h, z + lean - w * 0.6], 1.15 + h * 0.03, { k: 0.8, m: 1 }); if (h > 10) S.fin(b, [6.4, y - 6, z + w * 0.7], [6.6, y - 7, z - w * 0.7], [10.5, y + h * 0.42, z + lean * 0.8 - 2], 0.95, { both: true, k: 0.8, m: 1 }); }
    S.fin('elL', [32, 52, -2], [33, 40, 6], [36, 45, -11], 0.9, { k: 0.9, m: 1 }).fin('elL', [33, 42, 5], [32, 32, 12], [35.5, 35, -1], 0.8, { k: 0.9, m: 1 }).el('shL', [22, 82, 5], [8, 4.4, 9], { rz: -34, k: 0.8, m: 2 }).el('shL', [26, 77, 5], [6.6, 4, 8], { rz: -58, k: 0.8, m: 2 }).el('knL', [17, 27.5, 9.4], [4.2, 5.2, 3], { k: 0.8, m: 2 });
    for (const [x, y, z] of [[5.7, 82.4, 39.4], [6.4, 80.8, 36.4], [5, 81.6, 43]]) S.eyes.push([x, y, z, 1]);
    S.seam([[1.6, 64, 20.6], [3.4, 58, 12.6], [1.6, 50, 6]], 1.3, 0.9).seam([[12, 86, 2], [13, 80, -12], [11, 68, -20], [9, 54, -25], [6, 44, -40], [4, 34, -60], [3, 25, -80]], 1.2, 1).seam([[12, 76, 16], [21, 64, 13], [29, 50, 10]], 1.1, 0.7).seam([[31, 42, 14], [28, 30, 23]], 1, 1).seam([[14, 36, 4], [17, 27, 9]], 1, 0.6).seam([[4.4, 73.4, 30], [4.6, 73.2, 44]], 0.9, 1); S.core = [0, 64, 19, 4.4]; return [S, 28000];
  },
  // 悬冠：头后撑开一圈骨冠，肢体修长，喷吐光束
  crown() {
    const S = body({ bulk: 0.92, arm: 1.12, tail: 1.02, leg: 0.94, hand: 1.02 });
    S.el('head', [0, 82, 31], [7.4, 7.2, 9], { k: 4 }).rc('head', [0, 79.8, 37], [0, 76.6, 46], 6, 3.6, { k: 2.6 }).chain('head', [[0, 86, 37, 2.4], [0, 82, 44, 1.6], [0, 77.6, 49.5, 0.5]], { k: 1, m: 2 }).rc('head', [5.4, 80, 33], [5, 76.4, 42], 3, 1.8, { both: true, k: 1.8 });
    // 下颚左右分开，像虫的口器
    S.chain('jaw', [[5, 74, 31, 3], [6, 70.4, 39, 2.4], [3.6, 68.8, 47, 1.5], [1, 69.4, 51, 0.3]], { both: true, k: 1.4 }).chain('jaw', [[7.6, 75, 33, 1.8], [10.4, 72, 42, 1.4], [8, 70, 51, 0.12]], { both: true, k: 0.9, m: 1 }).rc('jaw', [0, 72.4, 33], [0, 71, 39], 3.4, 1.8, { k: 2 }); teeth(S, 'head', [[4, 75, 40, 2.6], [3, 74, 43.6, 2.8], [1.2, 73.4, 46.4, 2.6]], false); teeth(S, 'jaw', [[4.6, 71.6, 41.6, 2.2], [3.4, 70.4, 45.4, 2]], true); S.cut('el', 'head', [0, 73.8, 42], [4, 2, 7], { k: 1 });
    // 骨冠：九根骨刺撑起一圈薄膜，向后倾
    const N = 9, tip = (i, r) => { const a = (i / (N - 1) - 0.5) * Math.PI * 1.18; return [Math.sin(a) * r * 1.12, 85 + Math.cos(a) * r, 27 - 5 * (r / 30) - Math.cos(a) * 2]; }; for (let i = 0; i < N; i++) { const L = 37 + (i % 2 ? -5 : 4) + (i === (N - 1) / 2 ? 8 : 0), a = tip(i, 6), m = tip(i, L * 0.6), t = tip(i, L); S.chain('head', [[...a, 2.7], [...m, 1.9], [...t, 0.14]], { k: 0.9, m: 1 }); if (i < N - 1) { const b = tip(i + 1, 6), c = tip(i + 0.5, L * 0.70), d = tip(i, L * 0.74), e = tip(i + 1, L * 0.74); S.fin('head', a, b, c, 1.05, { k: 0.8, m: 3 }).fin('head', a, c, d, 0.85, { k: 0.5, m: 3 }).fin('head', b, c, e, 0.85, { k: 0.5, m: 3 }); } }
    carapace(S, { n: 6, w: 10, h: 3.6, from: 1 }); S.el('shL', [21.5, 82, 5], [8, 4.4, 9], { rz: -34, k: 0.8, m: 2 }).chain('shL', [[22, 85, 2, 2.4], [27, 93, -3, 1.5], [29, 99, -10, 0.12]], { k: 1, m: 1 }).chain('shL', [[25, 80, 1, 2], [32, 84, -4, 1.2], [36, 87, -11, 0.12]], { k: 1, m: 1 }).el('elL', [33.4, 38, 10], [3, 11, 5.4], { rz: 6, rx: -30, k: 0.8, m: 2 }).el('knL', [16.8, 27.5, 9.2], [4, 5.2, 3], { k: 0.8, m: 2 }); for (let i = 0; i < 5; i++) S.chain(['chest', 'spine', 'spine', 'hip', 't1'][i], [[0, 88 - i * 9, -12 - i * 5.4, 2], [0, 93 - i * 9.4, -20 - i * 5.8, 0.12]], { k: 1, m: 1 });
    for (const [x, y, z] of [[5.6, 83.6, 37.6], [6.4, 81.4, 36], [4.4, 85.2, 38], [6.6, 84.2, 34]]) S.eyes.push([x, y, z, 0.9]);
    S.seam([[1.4, 66, 20], [2.6, 58, 12.6], [1.2, 49, 6]], 1.4, 1).seam([[3, 74, 16], [3.4, 74.6, 28]], 1.5, 1.1).seam([[12, 76, 16], [21, 62, 13], [28, 46, 10]], 1.1, 0.8).seam([[30, 40, 14], [27, 26, 22]], 1, 1).seam([[14, 36, 4], [16.4, 27, 9]], 1, 0.6); S.core = [0, 66, 19.4, 4.6]; return [S, 30000];
  },
  // 沧溟：最终巨兽。鲸一样厚重的躯干，四臂，三瓣巨颚，背帆，满身藤壶
  abyss() {
    const S = body({ bulk: 1.24, arm: 1.0, tail: 1.06, leg: 1.18, hand: 1.24 });
    S.joint('a2L', 'chest', [15, 62, 15]).joint('e2L', 'a2L', [22, 50, 24]).joint('h2L', 'e2L', [14, 43, 36]);
    S.el('head', [0, 81, 33], [11, 9, 12.5], { k: 5 }).rc('head', [0, 80, 40], [0, 77.4, 53], 9, 6.4, { k: 3.4, flat: [0, 1, 0], fk: 0.7 }).el('head', [0, 87.4, 38], [7.6, 3.6, 12.6], { rx: -14, k: 0.9, m: 2 }).chain('head', [[4, 88, 34, 3], [8.6, 85, 43, 2.4], [6.4, 81.4, 53, 1.2]], { both: true, k: 1.3, m: 2 }).el('head', [9.4, 79, 34], [4, 6, 8], { both: true, k: 1.4, rz: 10 });
    // 头顶向后的长角，再加一对向前弯的獠牙
    S.chain('head', [[6, 87, 32, 4], [11, 97, 25, 3.2], [14, 107, 13, 2.2], [13, 113, -1, 0.15]], { both: true, k: 1.4, m: 1 }).chain('head', [[10, 84, 30, 3], [18, 90, 24, 2.3], [24, 95, 14, 1.5], [26, 98, 3, 0.12]], { both: true, k: 1.3, m: 1 }).chain('head', [[0, 90, 36, 2.8], [0, 98, 32, 2], [0, 105, 23, 0.12]], { k: 1.2, m: 1 }).chain('head', [[7.6, 77, 47, 2.6], [10.6, 70, 54, 2.1], [8.8, 63.6, 60, 1.2], [6, 62.6, 65, 0.12]], { both: true, k: 1, m: 1 });
    S.chain('jaw', [[8, 73, 31, 4.4], [8, 68.4, 42, 3.5], [4.8, 66.6, 53, 2.3], [1.6, 67.2, 57, 0.8]], { both: true, k: 1.6 }).rc('jaw', [0, 70, 33], [0, 67.4, 46], 5, 3, { k: 2 }).chain('jaw', [[7.6, 68, 44, 1.8], [9.4, 72.4, 50, 1.2], [8, 77, 53, 0.12]], { both: true, k: 0.8, m: 1 }); S.cut('el', 'head', [0, 73, 48], [7.2, 2.6, 12], { k: 1.2 });
    teeth(S, 'head', [[6.6, 74.6, 41, 3.4], [6.4, 74.2, 45, 3.8], [5.8, 73.8, 49, 4], [4.4, 73.2, 53, 4], [1.9, 72.8, 56.4, 3.6]], false); teeth(S, 'jaw', [[5.6, 70.4, 42, 3], [5.2, 69.8, 46, 3.2], [4.2, 69.2, 50, 3.2], [2.4, 68.8, 53.6, 3]], true);
    // 胸前一对小臂
    S.rc('a2L', [15, 62, 14], [22, 50, 24], 5.4, 4, { k: 2.4 }).rc('e2L', [22, 50, 24], [14.4, 44, 35], 4.2, 2.8, { k: 1.8 }).el('h2L', [14, 43.4, 36.5], [3.4, 2.8, 3.6], { k: 1.6 }); for (let i = 0; i < 3; i++) S.chain('h2L', [[13 + i * 1.8, 42.6, 38, 1.5], [12 + i * 2.2, 41, 43, 1], [11 + i * 2, 37.4, 45, 0.1]], { k: 0.7, m: 1 });
    carapace(S, { n: 8, w: 19, h: 6.6 });
    S.el('shL', [27, 84, 4], [13, 7, 14], { rz: -28, k: 0.8, m: 2 }).el('shL', [32.5, 78, 4], [10.6, 6.2, 12.4], { rz: -52, k: 0.8, m: 2 }).el('shL', [35.4, 70, 4], [8.6, 5.4, 10.4], { rz: -70, k: 0.8, m: 2 }).chain('shL', [[26, 89, 2, 4], [32, 99, -3, 2.8], [34, 108, -12, 0.15]], { k: 1.1, m: 1 }).chain('shL', [[33, 84, 0, 3.2], [41, 91, -5, 2.2], [45, 97, -14, 0.15]], { k: 1.1, m: 1 }).chain('shL', [[37, 76, -1, 2.6], [45, 79, -6, 1.7], [50, 82, -14, 0.12]], { k: 1.1, m: 1 });
    S.el('elL', [42, 44, 9], [4.6, 11, 8], { rz: 8, rx: -28, k: 0.8, m: 2 }).el('elL', [39.8, 32.5, 15.4], [4.4, 8, 7], { rz: 6, rx: -30, k: 0.8, m: 2 }).chain('elL', [[44, 48, 3, 2.6], [48, 51, -5, 1.6], [49, 52, -14, 0.12]], { k: 1, m: 1 }).el('thL', [24.6, 39, -3], [4.8, 10, 9.4], { rz: 18, k: 0.9, m: 2 }).el('knL', [22.4, 27.5, 10], [5.6, 6, 3.8], { k: 0.8, m: 2 });
    // 背帆：骨刺撑起的薄膜，狂暴时发亮
    const F = [['neck', 90, 16, 9, 2], ['chest', 96, 6, 17, -3], ['chest', 97, -5, 24, -9], ['chest', 92, -15, 27, -16], ['spine', 82, -23, 25, -21], ['spine', 70, -28, 20, -21], ['hip', 58, -32, 15, -18], ['t1', 49, -42, 12, -14], ['t2', 40, -57, 9, -11], ['t3', 31, -74, 7, -9]]; F.forEach(([b, y, z, h, l], i) => { S.chain(b, [[0, y - 5, z, 2.8], [0, y + h * 0.55, z + l * 0.42, 1.8], [0, y + h, z + l, 0.14]], { k: 1, m: 1 }); const q = F[i + 1]; if (q) S.fin(b, [0, y - 4, z], [0, q[1] - 4, q[2]], [0, y + h * 0.66, z + l * 0.55], 0.95, { k: 0.8, m: 3 }).fin(b, [0, q[1] - 4, q[2]], [0, y + h * 0.66, z + l * 0.55], [0, q[1] + q[3] * 0.62, q[2] + q[4] * 0.5], 0.8, { k: 0.6, m: 3 }); });
    // 藤壶和寄生瘤，集中在肩背
    let s = 5; const rr = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const u = rr() * 2 - 1, v = rr(), x = u * 22, z = 6 - v * 26, y = 91 - Math.abs(u) * 11 - v * v * 10, r = 1.2 + rr() * 1.7; S.rc('chest', [x, y - 1, z], [x * 1.05, y + r * 1.3, z - 0.4], r, r * 0.62, { k: 0.6, m: 2 }).cut('el', 'chest', [x * 1.055, y + r * 1.9, z - 0.5], [r * 0.42, r, r * 0.42], { k: 0.3 }); }
    for (const [x, y, z] of [[9.4, 83.4, 42], [10.4, 80.6, 40.4], [8.4, 82, 46.6], [11, 83.2, 37.4], [7.2, 80.4, 50.4]]) S.eyes.push([x, y, z, 1.25]);
    S.seam([[2, 66, 21.6], [5, 58, 15], [3, 49, 7]], 1.7, 1).seam([[10, 70, 20], [13, 60, 13], [10, 50, 5]], 1.2, 0.8).seam([[17, 78, 17], [28, 66, 15], [38, 52, 12]], 1.4, 0.9).seam([[38, 46, 15], [34, 34, 24]], 1.3, 1).seam([[20, 40, 6], [23, 28, 11], [19, 14, 0]], 1.3, 0.8).seam([[5, 70, 17], [6, 71, 30]], 1.6, 1.2).seam([[17, 86, -4], [18, 80, -16], [15, 66, -23], [12, 52, -28], [8, 42, -46], [6, 32, -66]], 1.4, 1); S.core = [0, 65, 21, 6.5]; return [S, 58000];
  },
  // 巢柱：扭绞的肉柱，裂口里鼓着发光的卵囊
  nest() {
    const S = new Shape(); S.joint('hip', '', [0, 0, 0]); const N = 5; for (let i = 0; i < N; i++) { const a0 = i / N * 6.283, P = []; for (let k = 0; k <= 9; k++) { const u = k / 9, a = a0 + u * 3.4, r = mix(17, 4.2, ss(0, 0.5, u)) + 5 * ss(0.55, 0.8, u) * (1 - ss(0.85, 1, u)); P.push([Math.cos(a) * r, u * 88 - 5, Math.sin(a) * r, mix(5.6, 1, u ** 1.3) + (k % 3 === 1 ? 0.8 : 0)]); } S.chain('hip', P, { k: 3.2 }); const q = P[9]; S.rc('hip', [q[0], q[1], q[2]], [q[0] * 2.6, q[1] + 13, q[2] * 2.6], 1.2, 0.12, { k: 1, m: 1 }); for (const k of [0, 1, 3, 5]) { const [x, y, z, r] = P[k]; S.rc('hip', [x, y + 2, z], [x * 1.7, y + 10 + k, z * 1.7], r * 0.42, 0.12, { k: 1.2, m: 1 }); } S.rc('hip', [Math.cos(a0 + 0.3) * 17, -2, Math.sin(a0 + 0.3) * 17], [Math.cos(a0 + 0.1) * 36, -3, Math.sin(a0 + 0.1) * 36], 6, 2, { k: 4 }); }
    S.el('hip', [0, 57, 0], [9.6, 14, 9.6], { k: 2.4, m: 3 }).el('hip', [0, 30, 0], [7.6, 13, 7.6], { k: 2, m: 3 }); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 12 + i * 9; S.el('hip', [Math.cos(a) * 8.6, y, Math.sin(a) * 8.6], [3.4, 4.2, 3.4], { k: 1.2, m: 3 }); } S.core = [0, 57, 0, 0.1]; return [S, 9000];
  },
};

// ---------- 求值与成网 ----------
// MS：减面器。返回 { head, parts }，字段和游戏里用的一致
// lo：手机用，网格粗一档，算得快、面也少
export function buildBeast(id, MS, lo = false) {
  const [S, full] = SPECIES[id](), nest = id === 'nest', target = Math.round(full * (lo && !nest ? 0.65 : 1)), P = S.P, C = S.C, E = S.eyes.flatMap(([x, y, z, r]) => [[x, y, z, r], [-x, y, z, r]]);
  // 起伏最多把表面推动一个单位，离表面更远的地方不用算
  const relief = (x, y, z, d) => { if (d > 1.4 || d < -1.4) return d; if (nest) return d - (Math.abs(vn(x * 0.35, y * 0.10, z * 0.35, 3) - 0.5) * -2.2 + 0.5); const fold = Math.abs(Math.sin((y + vn(x * 0.09, y * 0.05, z * 0.09, 7) * 9) * 0.55)); const c = cell(x * 0.17, y * 0.17, z * 0.17, 11), m = ss(0.42, 0.62, vn(x * 0.045, y * 0.045, z * 0.045, 5)); return d - (ss(0, 0.34, c) - 0.6) * 0.62 * (0.35 + 0.65 * m) + (1 - fold) * 0.28 * (1 - m) - (vn(x * 0.5, y * 0.5, z * 0.5, 9) - 0.5) * 0.5; };
  const raw = (x, y, z, L, Q) => { let d = 60; for (let i = 0; i < L.length; i++) d = smin(d, L[i].f(x, y, z), L[i].k); for (let i = 0; i < Q.length; i++) d = -smin(-d, Q[i].f(x, y, z), Q[i].k); return d; }, field = (x, y, z, L, Q) => relief(x, y, z, raw(x, y, z, L, Q));
  // 一层层把空间切小：每一块只留下真正影响它的形体，离表面远的块直接丢掉
  const h = (nest ? 0.68 : id === 'abyss' ? 0.8 : 0.78) * (lo ? 1.22 : 1), B = 4, blocks = [], BIG = 32, N = 512, OX = -N / 2 * h, OY = -4 - h * 2, OZ = -150, key = (i, j, k) => (k * N + j) * N + i; const split = (i, j, k, n, Lp, Qp) => { const R = n * h * 0.8661, x = OX + (i + n / 2) * h, y = OY + (j + n / 2) * h, z = OZ + (k + n / 2) * h; let m = 1e9; const v = Lp.map((p) => { const d = p.f(x, y, z); if (d < m) m = d; return d; }); if (m > R * 1.35 + 3) return; const lim = m + R * 2.5 + 1.5, L = Lp.filter((p, q) => v[q] < lim + p.k), Q = Qp.filter((p) => p.f(x, y, z) < R * 1.35 + 3); if (n === B) { if (!Q.length && raw(x, y, z, L, Q) < -(R * 1.35 + 2.4)) return; blocks.push([i, j, k, L, Q]); return; } const t = n / 2; for (let a = 0; a < 8; a++) split(i + (a & 1) * t, j + (a >> 1 & 1) * t, k + (a >> 2) * t, t, L, Q); };
  for (let k = 0; k * h < 260; k += BIG) for (let j = 0; j * h < 140; j += BIG) for (let i = 0; i < N; i += BIG) split(i, j, k, BIG, P, C);
  // 每个跨越表面的小格出一个顶点，再把共用一条棱的四个格子连成两片三角
  const cells = new Map(), V = [], I = [], n1 = B + 1, G = [], own = new Map(); for (const [i, j, k, L, Q] of blocks) { const F = new Float32Array(n1 * n1 * n1); let q = 0; for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) F[q++] = field(OX + (i + a) * h, OY + (j + b) * h, OZ + (k + c) * h, L, Q); let lo = 1e9, hi = -1e9; for (const v of F) { if (v < lo) lo = v; if (v > hi) hi = v; } if (lo > 0 || hi < 0) continue; G.push([i, j, k, F]);
    for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) { const o = (c * n1 + b) * n1 + a; let m = 0, n = 0, X = 0, Y = 0, Z = 0; for (let e = 0; e < 8; e++) if (F[o + (e & 1) + (e >> 1 & 1) * n1 + (e >> 2) * n1 * n1] < 0) m |= 1 << e; if (m === 0 || m === 255) continue; for (let e = 0; e < 8; e++) for (let g = 1; g < 8; g *= 2) { if (e & g) continue; const f = e | g; if ((m >> e & 1) === (m >> f & 1)) continue; const p = F[o + (e & 1) + (e >> 1 & 1) * n1 + (e >> 2) * n1 * n1], r = F[o + (f & 1) + (f >> 1 & 1) * n1 + (f >> 2) * n1 * n1], t = p / (p - r); X += (e & 1) + (g === 1 ? t : 0); Y += (e >> 1 & 1) + (g === 2 ? t : 0); Z += (e >> 2) + (g === 4 ? t : 0); n++; } cells.set(key(i + a, j + b, k + c), V.length / 3); V.push(OX + (i + a + X / n) * h, OY + (j + b + Y / n) * h, OZ + (k + c + Z / n) * h); } }
  const FC = [[1, [0, 0, 0, 0, -1, 0, 0, -1, -1, 0, 0, -1]], [n1, [0, 0, 0, 0, 0, -1, -1, 0, -1, -1, 0, 0]], [n1 * n1, [0, 0, 0, -1, 0, 0, -1, -1, 0, 0, -1, 0]]]; for (const [i, j, k, F] of G) for (let c = 0; c < B; c++) for (let b = 0; b < B; b++) for (let a = 0; a < B; a++) { const o = (c * n1 + b) * n1 + a, s = F[o] < 0; for (const [st, q] of FC) { if (s === F[o + st] < 0) continue; const v0 = cells.get(key(i + a, j + b, k + c)), v1 = cells.get(key(i + a + q[3], j + b + q[4], k + c + q[5])), v2 = cells.get(key(i + a + q[6], j + b + q[7], k + c + q[8])), v3 = cells.get(key(i + a + q[9], j + b + q[10], k + c + q[11])); if (v0 === undefined || v1 === undefined || v2 === undefined || v3 === undefined) continue; s ? I.push(v0, v1, v2, v0, v2, v3) : I.push(v0, v2, v1, v0, v3, v2); } }
  const pos = Float32Array.from(V), [all] = MS.simplify(Uint32Array.from(I), pos, 3, target * 3, 0.05, []), up = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }, size = new Uint32Array(up.length);
  // 角尖太细会断成悬空的小碎块，去掉
  for (let t = 0; t < all.length; t += 3) { const a = root(all[t]); up[root(all[t + 1])] = a; up[root(all[t + 2])] = a; } for (const v of all) size[root(v)]++;
  const idx = all.filter((v) => size[root(v)] > 90), re = new Map(), src = [], ix = new Uint16Array(idx.length); idx.forEach((v, i) => { let q = re.get(v); if (q === undefined) { re.set(v, q = src.length); src.push(v); } ix[i] = q; }); const nv = src.length; if (nv > 65535) throw new Error('顶点太多 ' + nv);
  // 逐顶点：法线、权重、环境遮蔽、材质
  const JN = S.J.map((j) => j[0]), p2 = new Float32Array(nv * 3), nor = new Int8Array(nv * 3), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), at4 = new Uint8Array(nv * 4), gl = new Uint8Array(nv * 4), ds = new Float32Array(P.length), max = [-1e9, -1e9, -1e9], seg = (x, y, z, a, b) => { const p = [x, y, z], v = sub(b, a), t = clamp(dot(sub(p, a), v) / dot(v, v), 0, 1); return hyp(x - a[0] - v[0] * t, y - a[1] - v[1] * t, z - a[2] - v[2] * t); };
  for (let i = 0; i < nv; i++) {
    const x = V[src[i] * 3], y = V[src[i] * 3 + 1], z = V[src[i] * 3 + 2], L = [], L2 = [], e = 0.45; [x, y, z].forEach((v, q) => { p2[i * 3 + q] = v; max[q] = Math.max(max[q], v); }); for (let q = 0; q < P.length; q++) { const d = ds[q] = P[q].f(x, y, z); if (d < 26) { L2.push(P[q]); if (d < 3.5 + P[q].k) L.push(P[q]); } } const Q = C.filter((p) => p.f(x, y, z) < 4), Q2 = C.filter((p) => p.f(x, y, z) < 20), f = (a, b, c) => field(a, b, c, L, Q);
    const n = norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]); for (let q = 0; q < 3; q++) nor[i * 3 + q] = Math.round(n[q] * 127);
    const W = new Map(), M = [0, 0, 0, 0]; let ms = 0; P.forEach((q, j) => { if (ds[j] > 16) return; W.set(q.b, (W.get(q.b) || 0) + Math.exp(-Math.max(0, ds[j]) / 1.7)); const w = Math.exp(-Math.max(0, ds[j] + 0.4) / 0.5); M[q.m] += w; ms += w; }); let T = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4); if (!T.length) T = [['hip', 1]]; const s = T.reduce((a, b) => a + b[1], 0); let left = 255; T.forEach(([b, w], q) => { const v = q === T.length - 1 ? left : Math.min(left, Math.round(w / s * 255)); left -= v; si[i * 4 + q] = JN.indexOf(b); sw[i * 4 + q] = v; }); if (left) sw[i * 4] += left;
    let ao = 0; for (const [r, k] of [[1.6, 0.3], [4, 0.3], [9, 0.25], [17, 0.2]]) ao += k * clamp(1 - field(x + n[0] * r, y + n[1] * r, z + n[2] * r, L2.length ? L2 : P, Q2) / r, 0, 1); if (y < 3 && !nest) ao = Math.max(ao, 0.5);
    let g = 0; for (const [Q, w, k] of S.seams) for (let q = 0; q + 1 < Q.length; q++) g = Math.max(g, k * Math.exp(-((seg(x, y, z, Q[q], Q[q + 1]) / (w * 2.2)) ** 2))); const c = S.core; g = Math.max(g, 0.9 * Math.exp(-((hyp(x - c[0], y - c[1], z - c[2]) / (c[3] * 1.5)) ** 2))); let eye = 0; for (const q of E) if (hyp(x - q[0], y - q[1], z - q[2]) < q[3] * 1.7) eye = 1; const bone = M[1] / ms, shell = M[2] / ms, mem = M[3] / ms; if (bone > 0.5) g *= 0.35;
    at4.set([clamp(1 - ao, 0, 1), bone, shell, mem].map((v) => Math.round(255 * v)), i * 4); gl[i * 4] = Math.round(255 * clamp(g, 0, 1)); gl[i * 4 + 1] = eye * 255;
  }
  return { head: { id, nv, ni: ix.length, joints: S.J, eyes: E, core: S.core, max }, full: I.length / 3, parts: { p: p2, nor, si, sw, A: at4, E: gl, ix } };
}
export const BEASTS = Object.keys(SPECIES);
