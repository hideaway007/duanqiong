// 后台线程的入口：收到 { kind, id, data } 就算出对应的模型、地图或噪声，把结果交回去
import { MeshoptSimplifier as MS } from 'meshoptimizer/simplifier';
import { buildBeast } from './beast.js';
import { buildMech } from './mech.js';
import { noise3D } from './noise.js';
import { mapData } from './map.js';
import { cached } from './cache.js';
import { skinData } from './skin.js';
const KIND = { noise: () => noise3D(), map: (q) => mapData(q.data), skin: (q) => skinData(q.data), beast: async (q) => { await MS.ready; return buildBeast(q.id, MS, q.lo); }, mech: async (q) => { await MS.ready; return buildMech(q.id, MS); } };
function usable(q, r) {
  if (q.kind === 'map') return r?.b?.n > 0 && r.b.x?.length === r.b.n && r.masks instanceof Map && r.roads?.length && r.rails?.length && r.wat?.length === r.RW * r.RH && r.grn?.length && r.far?.length;
  if (q.kind === 'noise') return r?.parts?.d?.length === 2 * r?.N ** 3;
  return !!(r?.parts?.ix?.length && (q.kind === 'skin' ? r.bones?.length : r.head));
}
export const work = (q) => cached(q.rev, q.id, () => KIND[q.kind](q), (r) => usable(q, r), () => { q.hit = true; });

if (typeof document !== 'undefined') window.dqLocalWork = work;
else if (typeof self !== 'undefined') self.onmessage = async ({ data: q }) => {
  try {
    const r = await work(q);
    const buffers = q.kind === 'map' ? [r.wat, r.grn, r.far, ...Object.values(r.b).filter(ArrayBuffer.isView)] : Object.values(r.parts);
    self.postMessage({ r, hit: q.hit }, [...new Set(buffers.map((a) => a.buffer))]);
  } catch (x) { self.postMessage({ err: String(x?.stack || x) }); }
};
