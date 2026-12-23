// 程序生成的噪声：二维 RGBA（fbm、fbm、细胞边界、细胞圆团）和三维 RG（柔和 fbm、团块）。
import * as THREE from 'three';
import { rng } from '../util.js';

export function makeNoise2D() {
  const N = 256, r = rng(7), data = new Uint8Array(N * N * 4), grid = (p) => Array.from({ length: p * p }, () => r());
  const vn = (g, p, x, y) => { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const a = g[(yi % p) * p + (xi % p)], b = g[(yi % p) * p + ((xi + 1) % p)], c = g[((yi + 1) % p) * p + (xi % p)], d = g[((yi + 1) % p) * p + ((xi + 1) % p)]; return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy; };
  const oct = (ps) => ps.map((p) => ({ p, g: grid(p) })), A = oct([4, 8, 16, 32, 64]), B = oct([6, 12, 24, 48, 96]);
  const fbm = (o, u, v) => { let s = 0, a = 0.5, n = 0; for (const { p, g } of o) { s += a * vn(g, p, u * p, v * p); n += a; a *= 0.5; } return s / n; };
  const P = 10, pts = Array.from({ length: P * P }, () => [r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4, cx = Math.floor(u * P), cy = Math.floor(v * P); let d1 = 9, d2 = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const q = pts[((cy + oy + P) % P) * P + ((cx + ox + P) % P)], dx = cx + ox + q[0] - u * P, dy = cy + oy + q[1] - v * P, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    data[i] = Math.min(1, Math.max(0, (fbm(A, u, v) - 0.22) / 0.56)) * 255; data[i + 1] = Math.min(1, Math.max(0, (fbm(B, u, v) - 0.22) / 0.56)) * 255; data[i + 2] = Math.min(1, d2 - d1) * 255; data[i + 3] = Math.max(0, 1 - d1) * 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function makeNoise3D(N = 64) {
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
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
