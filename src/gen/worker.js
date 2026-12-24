// 后台线程的入口：收到 { kind, id, data } 就算出对应的模型、地图或噪声，把结果交回去
import { MeshoptSimplifier as MS } from 'meshoptimizer/simplifier';
import { buildBeast } from './beast.js';
import { buildMech } from './mech.js';
import { noise3D } from './noise.js';
import { mapData } from './map.js';
import { skinData } from './skin.js';
const KIND = { noise: () => noise3D(), map: (q) => mapData(q.data), skin: (q) => skinData(q.data), beast: async (q) => { await MS.ready; return buildBeast(q.id, MS, q.lo); }, mech: async (q) => { await MS.ready; return buildMech(q.id, MS); } };
export const work = async (q) => KIND[q.kind](q);
if (typeof document === 'undefined' && typeof self !== 'undefined') self.onmessage = async (e) => { try { const r = await work(e.data); self.postMessage({ r }, Object.values(r.parts || {}).map((a) => a.buffer)); } catch (x) { self.postMessage({ err: String(x?.stack || x) }); } };
