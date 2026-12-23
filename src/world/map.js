// 解码打包好的东京地图，并把道路、铁路折线还原成米制坐标。
import url from '../data/tokyo.bin';
import { MIRROR } from '../config.js';

export async function loadMap() {
  const res = await (window.dqBoot?.take('tokyo') ?? fetch(url));
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n; const S = {};
  for (const k in head.s) { S[k] = new Uint8Array(buf, o, head.s[k][1]); o += head.s[k][1]; }
  const u16 = (a) => { const N = a.length / 2, r = new Uint16Array(N); for (let i = 0; i < N; i++) r[i] = a[i] | (a[N + i] << 8); return r; };
  const { HX, HZ } = head, M = { ...head, wat: S.wat, grn: S.grn, far: S.far };
  const bx = u16(S.bx), bz = u16(S.bz), bw = u16(S.bw), bd = u16(S.bd), bh = u16(S.bh); M.b = { n: head.nb, x: Float32Array.from(bx, (v) => v / 65535 * 2 * HX - HX), z: Float32Array.from(bz, (v) => v / 65535 * 2 * HZ - HZ), w: Float32Array.from(bw, (v) => v / 10), d: Float32Array.from(bd, (v) => v / 10), r: Float32Array.from(S.br, (v) => v / 256 * Math.PI / 2), h: Float32Array.from(bh, (v) => v / 10) };
  M.masks = new Map(); for (let i = 0, p = 0; i < S.mi.length; i += 3) { const id = S.mi[i] | (S.mi[i + 1] << 8) | (S.mi[i + 2] << 16), nx = S.mb[p++], nz = S.mb[p++], rows = []; for (let k = 0; k < nz; k++) { rows.push(S.mb[p] | (S.mb[p + 1] << 8)); p += 2; } M.masks.set(id, { nx, nz, rows }); }
  const lines = (k) => { const c = S[k + 'c'], m = S[k + 'm'], b = S[k + 'p'], out = []; let p = 0; const rd = () => { let v = 0, s = 0, q; do { q = b[p++]; v |= (q & 127) << s; s += 7; } while (q & 128); return (v >>> 1) ^ -(v & 1); }; for (let i = 0; i < m.length; i++) { const N = c[i * 2] | (c[i * 2 + 1] << 8), l = new Float32Array(N * 2); let x = 0, z = 0; for (let j = 0; j < N; j++) { x += rd(); z += rd(); l[j * 2] = x / 5; l[j * 2 + 1] = z / 5; } out.push({ m: m[i], l }); } return out; };
  M.roads = lines('r').map((r) => ({ l: r.l, w: r.m & 7, e: (r.m >> 3) & 1, W: 20 + (r.m >> 5) * 5 })); M.rails = lines('t').map((r) => ({ l: r.l, e: r.m & 1, w: 8 }));
  const la = head.lat0 * Math.PI / 180, C = 40075016.686 * Math.cos(la), v0 = 0.5 - Math.log((1 + Math.sin(la)) / (1 - Math.sin(la))) / (4 * Math.PI), CX = 58210 / 65536;
  M.ll = (lon, lat) => { const s = Math.sin(lat * Math.PI / 180); return [((lon + 180) / 360 - CX) * C, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) - v0) * C]; };
  M.X = HX + MIRROR; M.Z = HZ + MIRROR;
  // 栅格查询（越界处镜像）
  const refl = (x, h) => { x = Math.abs(((x + h) % (4 * h) + 4 * h) % (4 * h)); return x > 2 * h ? 4 * h - x : x; };
  const at = (a) => (x, z) => a[Math.min(M.RH - 1, Math.floor(refl(z, HZ) / (2 * HZ) * M.RH)) * M.RW + Math.min(M.RW - 1, Math.floor(refl(x, HX) / (2 * HX) * M.RW))] / 255;
  M.water = at(M.wat); M.green = at(M.grn); const far = (x, z) => { const i = Math.floor((x + M.FH) / (2 * M.FH) * M.FX), j = Math.floor((z + M.FH) / (2 * M.FH) * M.FX); return i < 0 || j < 0 || i >= M.FX || j >= M.FX ? 0 : M.far[j * M.FX + i] / 255; };
  M.isWater = (x, z) => (Math.abs(x) < M.X && Math.abs(z) < M.Z ? M.water(x, z) : far(x, z)) > 0.5;
  const HUBS = [[139.703, 35.6945, 520], [139.7005, 35.6595, 520], [139.7714, 35.6997, 420], [139.765, 35.6717, 560], [139.7585, 35.666, 420], [139.7315, 35.6628, 380], [139.7745, 35.7085, 420], [139.7705, 35.6917, 420], [139.7236, 35.6262, 260], [139.71, 35.6467, 300], [139.7365, 35.629, 260], [139.7671, 35.6812, 420], [139.6995, 35.6896, 460]].map(([a, b, r]) => [...M.ll(a, b), r]);
  // 商业繁华程度 0..1：决定霓虹、店面和行人灯光
  M.busy = (x, z) => { let s = 0; for (const [a, b, r] of HUBS) { const d = Math.hypot(x - a, z - b); s = Math.max(s, 1 - (d / r - 0.35) / 1.4); } return Math.max(0, Math.min(1, s)); };
  return M;
}
// 折线的镜像副本，让道路和铁路延伸到真实地图之外
export function mirrored(M, lines) {
  const out = []; for (const r of lines) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.l.length; i += 2) { x0 = Math.min(x0, r.l[i]); x1 = Math.max(x1, r.l[i]); z0 = Math.min(z0, r.l[i + 1]); z1 = Math.max(z1, r.l[i + 1]); } const sx = [0], sz = [0]; if (x1 > M.HX - MIRROR) sx.push(1); if (x0 < -M.HX + MIRROR) sx.push(-1); if (z1 > M.HZ - MIRROR) sz.push(1); if (z0 < -M.HZ + MIRROR) sz.push(-1);
    for (const a of sx) for (const b of sz) { if (!a && !b) { out.push(r); continue; } const l = r.l.map((v, i) => (i & 1 ? (b ? 2 * b * M.HZ - v : v) : (a ? 2 * a * M.HX - v : v))); out.push({ ...r, l, mir: true }); } } return out;
}
