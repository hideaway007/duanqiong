import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { City } from '../src/world/city.js';

// 小型合成地图：一条街上高矮不一的楼，外加一栋 L 形楼
function world() {
  const L = [[0, 0, 30, 30, 0, 60], [120, 0, 24, 40, 0.4, 90], [240, 0, 40, 40, 0, 140], [0, 120, 9, 10, 0.2, 7], [120, 120, 36, 36, 0, 30], [240, 130, 20, 20, 1, 45]], F = (k) => Float32Array.from(L, (r) => r[k]);
  const M = { HX: 5000, HZ: 5000, X: 7400, Z: 7400, b: { n: L.length, x: F(0), z: F(1), w: F(2), d: F(3), r: F(4), h: F(5) }, masks: new Map([[4, { nx: 4, nz: 4, rows: [15, 15, 3, 3] }]]), busy: () => 0, isWater: () => false }; return M;
}
const make = (extra = []) => new City(new THREE.Scene(), world(), {}, extra), run = (c, s) => { for (let t = 0; t < s; t += 1 / 60) c.update(1 / 60); }, V = (x, y, z) => new THREE.Vector3(x, y, z);

test('楼内是实心，街道是空的，L 形缺口可以穿过', () => {
  const c = make(); assert.ok(c.solid(0, 30, 0)); assert.ok(!c.solid(60, 5, 0)); assert.ok(!c.solid(0, 61, 0)); assert.ok(c.solid(110, 10, 110)); assert.ok(!c.solid(132, 10, 132));
});
test('站在屋顶上，地面高度等于楼高；旋转过的楼推出方向朝外', () => {
  const c = make(); assert.ok(Math.abs(c.floorAt(0, 0, 80) - 60) < 0.01); const k = c.hit(120 + 11 * Math.cos(0.4), 10, 11 * Math.sin(0.4)), o = c.pushOut(k, V(0, 0, 0)); assert.ok(k >= 0 && o.length() < 1.6 && o.x > 0);
});
test('完好的楼不占结构格子，被击中才拆解，只破坏范围内的部分', () => {
  const c = make(); assert.equal(c.active.length, 0); const n = c.damageSphere(V(14, 40, 0), 7); assert.ok(n > 0); assert.equal(c.active.length, 1); assert.ok(c.solid(0, 10, 0)); assert.ok(!c.solid(12, 40, 0)); assert.ok(c.solid(240, 40, 0));
});
test('底层被掏空后整栋楼倒塌，格子和编组全部回收', () => {
  const c = make(); c.damageSphere(V(240, 6, 0), 30); run(c, 22); assert.equal(c.groups.length, 0); assert.ok(!c.solid(240, 100, 0), '高层应已倒下'); assert.equal(c.fg.length, 255);
});
test('光波在指定高度切断大楼：上半截脱落，下半截还在', () => {
  const c = make(), k = c.hit(240, 50, 0); assert.ok(c.sever(k, 70, V(1, 0, 0))); run(c, 20); assert.ok(c.solid(240, 20, 0)); assert.ok(!c.solid(240, 120, 0));
});
test('小房子被直接炸碎；光束贯穿一整排楼', () => {
  const c = make(); c.damageSphere(V(0, 3, 120), 8); assert.ok(!c.solid(0, 3, 120)); const hits = [], n = c.damageCapsule(V(-80, 30, 0), V(400, 30, 0), 6, { hits }); assert.ok(n > 10 && hits.length > 5); for (const x of [0, 120, 240]) assert.ok(!c.solid(x, 30, 0));
});
test('细光弹打在高楼任意高度都能命中', () => { for (let y = 4; y < 138; y += 3.7) { const c = make(); assert.ok(c.damageSphere(V(219, y, 3), 4) > 0, `高度 ${y} 没打中`); } });
test('高架桥面也能被炸断', () => { const c = make([{ x: 500, z: 0, r: 0, w: 10, d: 22, h: 1.9, y: 11, st: 6 }]); assert.ok(c.solid(500, 12, 0)); assert.ok(!c.solid(500, 5, 0)); c.damageSphere(V(500, 12, 0), 14); assert.ok(!c.solid(500, 12, 0)); });
test('重建后所有楼恢复完好，资源归零', () => {
  const c = make(); c.damageCapsule(V(-80, 20, 0), V(400, 20, 0), 12); run(c, 2); c.rebuild(); assert.equal(c.active.length, 0); for (const x of [0, 120, 240]) assert.ok(c.solid(x, 20, 0)); assert.equal(c.free.length, 1); assert.equal(c.fg.length, 255);
});
test('分批装载保留原有房屋和屋顶，远处尚未绘制的楼也能受击', () => {
  const create = (stream) => {
    const m = world();
    m.b.x[1] += 3100; m.b.x[2] += 4100; m.b.x[4] += 4600; m.b.x[5] += 6200;
    return new City(new THREE.Scene(), m, {}, [], stream);
  };
  const all = create(false), mobile = create(true);
  assert.ok(mobile.solid(6440, 30, 130));
  assert.ok(mobile.damageSphere(V(6440, 30, 130), 12) > 0);
  const c = create(true);
  for (let i = 0; i < 10 && c.regions; i++) c.lod(V(0, 40, 0));
  assert.equal(c.regions, null);
  assert.equal(c.instances, all.instances);
  all.chunks.forEach(({ g }, k) => {
    for (const key of ['iA', 'iB', 'iC', 'iD']) assert.deepEqual(c.chunks[k].g.attributes[key].array, g.attributes[key].array);
  });
});
