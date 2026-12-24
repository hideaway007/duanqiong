// 解开紧凑格式的东京地图（src/pack/city.js）：大楼、道路是真实数据，矮民宅沿街排出来。在后台线程里跑，只返回数据；查询函数在 world/map.js
import { unpackCity, infill, ug, QP, AN } from '../pack/city.js';
import { rng } from '../util.js';

// 黑白图放大到 W×H 并把边缘抹平，岸线才不会是锯齿
function soft(a, w, h, W, H, r) { const t = new Float32Array(W * H), o = new Uint8Array(W * H), k = 1 / (2 * r + 1); for (let y = 0; y < H; y++) { const q = Math.min(h - 1, y * h / H | 0) * w; let s = 0; const at = (x) => a[q + Math.max(0, Math.min(w - 1, x * w / W | 0))]; for (let x = -r; x <= r; x++) s += at(x); for (let x = 0; x < W; x++) { t[y * W + x] = s; s += at(x + r + 1) - at(x - r); } } for (let x = 0; x < W; x++) { let s = 0; const at = (y) => t[Math.max(0, Math.min(H - 1, y)) * W + x]; for (let y = -r; y <= r; y++) s += at(y); for (let y = 0; y < H; y++) { o[y * W + x] = s * k * k * 255 + 0.5; s += at(y + r + 1) - at(y - r); } } return o; }
export function mapData(bytes) {
  const D = unpackCity(bytes), head = D.head, { HX, HZ, RW, RH, FX } = head, S = infill(D), nb = D.big.length + S.x.length, F = () => new Float32Array(nb), b = { n: nb, x: F(), z: F(), w: F(), d: F(), r: F(), h: F() }, r = rng(11);
  const M = { ...head, b, masks: new Map(), wat: soft(D.wat, RW, RH, RW, RH, 1), grn: soft(D.grn, RW >> 1, RH >> 1, RW, RH, 2), far: soft(D.far, FX, FX, FX, FX, 1) };
  D.big.forEach((q, i) => { b.x[i] = (q.x + 0.5) * QP - HX; b.z[i] = (q.y + 0.5) * QP - HZ; b.w[i] = ug(q.w); b.d[i] = ug(q.d); b.r[i] = q.r / AN * Math.PI / 2; b.h[i] = ug(q.h) * (0.95 + r() * 0.1); if (q.mask) M.masks.set(i, q.mask); }); for (const k of ['x', 'z', 'w', 'd', 'r', 'h']) b[k].set(S[k], D.big.length);
  M.roads = D.roads.map(({ m, p }) => ({ l: Float32Array.from(p), w: m & 7, e: m >> 3 & 1, W: 20 + (m >> 5) * 5 })); M.rails = D.rails.map(({ m, p }) => ({ l: Float32Array.from(p), e: m & 1, w: 8 }));
  return M;
}
