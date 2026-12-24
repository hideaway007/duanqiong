// 紧凑格式：压了再解必须一模一样，成品里用到的两份数据必须能解开。
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { cm } from '../src/pack/cm.js'; import { RC } from '../src/pack/rc.js'; import { mesh } from '../src/pack/mesh.js'; import { unpackCity } from '../src/pack/city.js'; import { squeeze, shrinkGLSL } from '../tools/mini/glsl.mjs';
const bin = (k) => new Uint8Array(readFileSync(new URL(`../src/data/${k}.bin`, import.meta.url)));
test('代码压缩：解开后和原文一致，中文也不丢', () => { const b = Buffer.from(readFileSync(new URL('../src/config.js', import.meta.url), 'utf8') + '断穹'.repeat(40)), z = cm(b, b.length, true); assert.ok(z.length < b.length * 0.6); assert.deepEqual(Buffer.from(cm(z, b.length, false)), b); });
test('网格：解码和编码得到同一份数据，位置误差不超过一格，含极细的面', () => {
  const pos = [], tri = [], n = 24, m = 12; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i / n * 6.2832, b = j / m * 6.2832; pos.push(Math.cos(a) * (2 + Math.cos(b)), Math.sin(b), Math.sin(a) * (2 + Math.cos(b))); const v = (x, y) => (x % n) * m + y % m; tri.push(v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i, j + 1)); }
  const k = pos.length / 3; pos.push(5, 0, 0, 6, 0, 0, 5.5, 0, 0, 5.4, 0.3, 0.2); tri.push(k, k + 1, k + 2, k + 1, k, k + 3); // 三点共线的面
  const o = { st: 0.01, sn: 0.004, fb: 2, vb: [3], ln: 1 }, face = Uint8Array.from({ length: tri.length / 3 }, (_, i) => i % 4), M = { pos, tri, face, vat: [Uint8Array.from({ length: pos.length / 3 }, (_, i) => i % 8)], line: new Map([[1, 1], [262144 + 2, 9]]) }, e = new RC(), A = mesh(e, M, o), B = mesh(new RC(e.end()), null, o);
  assert.deepEqual(B.tri, A.tri); assert.deepEqual(B.pos, A.pos); assert.deepEqual(B.face, A.face); assert.deepEqual(B.lines, A.lines); assert.deepEqual(B.vat, A.vat); A.inv.forEach((s, i) => assert.ok(Math.hypot(...[0, 1, 2].map((q) => pos[s * 3 + q] - A.pos[i * 3 + q])) < 0.009));
});
test('玄扇和东京的数据能完整解开', () => {
  const c = new RC(bin('xuan')), fb = c.bits(4), nb = c.bits(8); for (let i = 0; i < nb; i++) c.bits(8); for (let i = 0; i < 4 << fb; i++) c.bits(8); const st = c.bits(16) / 1e5, sn = c.bits(16) / 1e5, R = mesh(c, null, { st, sn, fb, vb: [3, 5, 4], ln: 1 }); assert.equal(R.tri.length / 3, 115762); assert.ok(R.vat[1].every((v) => v < nb / 2)); assert.ok(R.pos.every((v) => Math.abs(v) < 30));
  assert.ok(unpackCity(bin('tokyo')).head);
});
test('着色器压缩不破坏 # 指令', () => { assert.equal(squeeze('#define A 1\n float x = 1.0 ; // 注释\n#ifdef B\n x ++ ;\n#endif\n'), '#define A 1\nfloat x=1.0;\n#ifdef B\nx ++;\n#endif\n'); const s = shrinkGLSL('const a = `#define N ${n}u\n\nvarying vec3 v;\nvoid main(){ }`;'); assert.ok(s.includes('u\nvarying')); });
test('东京在不同引擎下的半格道路和楼体掩码不变', () => {
  const bytes = bin('tokyo'), hypot = Math.hypot;
  let city;
  try {
    // 模拟平方和开方的实现，原版的浮点方向预测在这里会发生分歧。
    Math.hypot = (x, y) => Math.sqrt(x * x + y * y);
    city = unpackCity(bytes);
  } finally { Math.hypot = hypot; }
  assert.equal(city.roads.length, 17092);
  assert.equal(city.roads[110].p[23], -1173);
  assert.equal(city.rails.length, 864);
  assert.equal(city.big.length, 48467);
  const masked = city.big.filter((q) => q.mask);
  assert.equal(masked.length, 8626);
  assert.ok(masked.every((q) => q.mask.rows.some(Boolean)));
  assert.equal(city.cells.n.reduce((a, b) => a + b, 0), 205526);
});
