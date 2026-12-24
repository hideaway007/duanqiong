// 三维噪声的数据：RG 两路，柔和 fbm 和团块。在后台线程里算，贴图由 gfx/textures.js 建
import { rng } from '../util.js';

export function noise3D(N = 64) {
  const r = rng(21), d = new Uint8Array(N * N * N * 2);
  const G = [4, 8, 16, 32].map((p) => ({ p, g: Float32Array.from({ length: p * p * p }, () => r()) })), S = (t) => t * t * (3 - 2 * t);
  const W = [4, 8, 14].map((p) => ({ p, q: Float32Array.from({ length: p * p * p * 3 }, () => r()) }));
  const wor = ({ p, q }, x, y, z) => { x *= p; y *= p; z *= p; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = ((((Z + k + p) % p) * p + ((Y + j + p) % p)) * p + ((X + i + p) % p)) * 3, dx = X + i + q[a] - x, dy = Y + j + q[a + 1] - y, dz = Z + k + q[a + 2] - z, e = dx * dx + dy * dy + dz * dz; if (e < m) m = e; } return 1 - Math.min(1, Math.sqrt(m)); };
  // 预先算好每个轴的插值下标，三线性插值只做查表
  const ax = G.map(({ p }) => Array.from({ length: N }, (_, i) => { const x = i / N * p, a = Math.floor(x); return [a % p, (a + 1) % p, S(x - a)]; }));
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 2) {
    let s = 0, a = 0.5; for (let k = 0; k < 4; k++) { const { p, g } = G[k], [x0, x1, fx] = ax[k][x], [y0, y1, fy] = ax[k][y], [z0, z1, fz] = ax[k][z], l = (A, B, t) => A + (B - A) * t, at = (Z, Y, X) => g[(Z * p + Y) * p + X]; s += a * l(l(l(at(z0, y0, x0), at(z0, y0, x1), fx), l(at(z0, y1, x0), at(z0, y1, x1), fx), fy), l(l(at(z1, y0, x0), at(z1, y0, x1), fx), l(at(z1, y1, x0), at(z1, y1, x1), fx), fy), fz); a *= 0.5; }
    const u = x / N, v = y / N, w = z / N; d[o] = Math.min(255, Math.max(0, (s / 0.9375 - 0.2) / 0.6 * 255)); d[o + 1] = (wor(W[0], u, v, w) * 0.55 + wor(W[1], u, v, w) * 0.3 + wor(W[2], u, v, w) * 0.15) * 255;
  }
  return { parts: { d }, N };
}
