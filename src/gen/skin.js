// 解开玄扇的紧凑网格（tools/mini/xuan.mjs 写出，没有贴图，颜色和材质跟着面走）。在后台线程里跑，绑骨骼和材质在 mech/skin.js
import { RC } from '../pack/rc.js';
import { mesh } from '../pack/mesh.js';
import { dress } from '../pack/dress.js';

export function skinData(bytes) {
  const c = new RC(bytes), fb = c.bits(4), nb = c.bits(8), rd = (n) => Array.from({ length: n }, () => c.bits(8)), bones = rd(nb), pal = rd(4 << fb), st = c.bits(16) / 1e5, sn = c.bits(16) / 1e5, { P, N, C, O, B, E, ix } = dress(mesh(c, null, { st, sn, fb, vb: [3, 5, 4], ln: 1 }), pal, c);
  return { bones, parts: { P: Float32Array.from(P), N: Int8Array.from(N), C: Uint8Array.from(C), O: Uint8Array.from(O), B: Uint8Array.from(B), E: Float32Array.from(E), ix } };
}
