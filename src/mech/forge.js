// 流霞、白鸢的网格：零件由后台线程生成（src/gen/mech.js），这里补上遮蔽、配好颜色，交给机体装配。
import * as THREE from 'three';
import { cached } from '../gen/cache.js';
import { models, cacheVersion, cacheHits } from '../gen/pool.js';
import { gpuAO } from '../gen/ao.js';

const D = {};
export async function loadMechs(renderer, ids = ['liu', 'bai'], background = false) {
  await Promise.all(ids.map(async (id) => {
    const m = await models()[id], { parts: p, head: h } = m;
    const ao = await cached(cacheVersion, id + '-ao', () => gpuAO(renderer, p, h.near, h.groups, background),
      (a) => a instanceof Uint8Array && a.length === p.P.length / 3, () => cacheHits.push(id + '-ao'));
    for (let i = 0; i < ao.length; i++) p.A[i * 4 + 1] = ao[i] * p.O[i] / 255;
    D[id] = m;
  }));
}
// 下标缓冲里前半是近景网格、后半是远景网格，共用顶点；assemble 按镜头距离切换。
// 属性：aA = [到硬棱的距离, 遮蔽, 自发光/8, 明暗]，aM = [金属度, 粗糙度, 材质类别/8, 随风摆动的权重]
export function forged(id) {
  const { head: h, parts: p } = D[id], n = p.P.length / 3, C = new Float32Array(n * 3), M = new Uint8Array(n * 4), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), T = h.mats.map((q) => ({ c: new THREE.Color(q.c), m: [q.m * 255, q.r * 255, (q.k || 0) * 32] }));
  for (let i = 0; i < n; i++) { const q = T[p.Q[i * 4 + 1]], l = p.A[i * 4 + 3] / 127.5; C[i * 3] = q.c.r * l; C[i * 3 + 1] = q.c.g * l; C[i * 3 + 2] = q.c.b * l; M[i * 4] = q.m[0]; M[i * 4 + 1] = q.m[1]; M[i * 4 + 2] = q.m[2]; M[i * 4 + 3] = p.Q[i * 4 + 2]; si[i * 4] = p.Q[i * 4]; sw[i * 4] = 255; }
  const g = new THREE.BufferGeometry(), F = (k, a, s, nr) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nr)); F('position', p.P, 3); F('normal', p.N, 4, true); F('color', C, 3); F('aA', p.A, 4, true); F('aM', M, 4, true); F('skinIndex', si, 4); F('skinWeight', sw, 4, true); g.setIndex(new THREE.BufferAttribute(p.ix, 1)); g.userData.lod = { near: h.near, far: h.far }; g.setDrawRange(0, h.near); return g;
}
