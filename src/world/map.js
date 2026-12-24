// 东京地图：数据由后台线程解开（src/gen/map.js），这里补上坐标换算和栅格查询。
import { MIRROR } from '../config.js';
import { models } from '../gen/pool.js';

export async function loadMap() {
  const M = await models().tokyo, { HX, HZ } = M;
  const la = M.lat0 * Math.PI / 180, C = 40075016.686 * Math.cos(la), v0 = 0.5 - Math.log((1 + Math.sin(la)) / (1 - Math.sin(la))) / (4 * Math.PI), CX = 58210 / 65536;
  M.ll = (lon, lat) => { const s = Math.sin(lat * Math.PI / 180); return [((lon + 180) / 360 - CX) * C, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) - v0) * C]; };
  M.X = HX + MIRROR; M.Z = HZ + MIRROR;
  // 栅格查询（越界处镜像）
  const refl = (x, h) => { x = Math.abs(((x + h) % (4 * h) + 4 * h) % (4 * h)); return x > 2 * h ? 4 * h - x : x; };
  const at = (a) => (x, z) => a[Math.min(M.RH - 1, Math.floor(refl(z, HZ) / (2 * HZ) * M.RH)) * M.RW + Math.min(M.RW - 1, Math.floor(refl(x, HX) / (2 * HX) * M.RW))] / 255;
  M.water = at(M.wat); M.green = at(M.grn); const far = (x, z) => { const i = Math.floor((x + M.FH) / (2 * M.FH) * M.FX), j = Math.floor((z + M.FH) / (2 * M.FH) * M.FX); return i < 0 || j < 0 || i >= M.FX || j >= M.FX ? 0 : M.far[j * M.FX + i] / 255; };
  M.isWater = (x, z) => (Math.abs(x) < M.X && Math.abs(z) < M.Z ? M.water(x, z) : far(x, z)) > 0.5;
  const HUBS = [[139.703, 35.6945, 520], [139.7005, 35.6595, 520], [139.7714, 35.6997, 420], [139.765, 35.6717, 560], [139.7585, 35.666, 420], [139.7315, 35.6628, 380], [139.7745, 35.7085, 420], [139.7705, 35.6917, 420], [139.7236, 35.6262, 260], [139.71, 35.6467, 300], [139.7365, 35.629, 260], [139.7671, 35.6812, 420], [139.6995, 35.6896, 460]].map(([a, b, r]) => [...M.ll(a, b), r]);
  // 商业繁华程度 0..1：决定霓虹、店面和行人灯光
  M.busy = (x, z) => { let s = 0; for (const [a, b, r] of HUBS) { if (Math.abs(x - a) >= 1.35 * r || Math.abs(z - b) >= 1.35 * r) continue; const d = Math.hypot(x - a, z - b); s = Math.max(s, 1 - (d / r - 0.35) / 1.4); } return Math.max(0, Math.min(1, s)); };
  return M;
}
// 折线的镜像副本，让道路和铁路延伸到真实地图之外
export function mirrored(M, lines) {
  const out = []; for (const r of lines) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.l.length; i += 2) { x0 = Math.min(x0, r.l[i]); x1 = Math.max(x1, r.l[i]); z0 = Math.min(z0, r.l[i + 1]); z1 = Math.max(z1, r.l[i + 1]); } const sx = [0], sz = [0]; if (x1 > M.HX - MIRROR) sx.push(1); if (x0 < -M.HX + MIRROR) sx.push(-1); if (z1 > M.HZ - MIRROR) sz.push(1); if (z0 < -M.HZ + MIRROR) sz.push(-1);
    for (const a of sx) for (const b of sz) { if (!a && !b) { out.push(r); continue; } const l = r.l.map((v, i) => (i & 1 ? (b ? 2 * b * M.HZ - v : v) : (a ? 2 * a * M.HX - v : v))); out.push({ ...r, l, mir: true }); } } return out;
}
