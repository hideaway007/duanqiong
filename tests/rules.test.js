import test from 'node:test';
import assert from 'node:assert/strict';
import { Soak, SKILLS, budget, Vitals, draft, settle, merge, sky, daylight, clock, blank, loadRecord, saveRecord, SUNSET } from '../src/run/rules.js';
import { UPS } from '../src/run/ups.js';
import { rng } from '../src/util.js';

test('普攻伤害与帧率无关：30 帧和 144 帧持续命中，总伤害几乎相同', () => {
  const run = (fps) => { const s = new Soak(); let d = 0; for (let t = 0; t < 4; t += 1 / fps) { s.tick(1 / fps); d += s.take('bolt', 8); } return d; }; assert.ok(Math.abs(run(30) - run(144)) < 4, `${run(30)} ${run(144)}`);
});
test('招式每放一次才补满一次额度，打中再多下也不超过总伤害', () => {
  const s = new Soak(); s.load('wave', 85); let d = 0; for (let i = 0; i < 200; i++) { s.tick(0.1); d += s.take('wave', 2); } assert.ok(Math.abs(d - 85) < 1e-6); assert.equal(s.take('wave', 9), 0); s.load('wave', 85); assert.equal(s.take('wave', 9), 9); assert.equal(s.take('没有的招式', 999), 10);
});
test('冷却和伤害表：三台机体每招都有，冷却越长伤害越高，没蓄满打折', () => {
  for (const m of SKILLS) { const L = ['missile', 'wave', 'cannon', 'meteor'].map((k) => m[k]); for (const q of L) assert.ok(q.cd >= 6 && q.d > 0 && q.h > 0); L.sort((a, b) => a.cd - b.cd); for (let i = 1; i < 4; i++) assert.ok(L[i].d >= L[i - 1].d || L[i].cd === L[i - 1].cd, JSON.stringify(L)); assert.ok(m.ult.d > L[3].d); }
  assert.equal(budget({ d: 100 }, 1), 100); assert.equal(budget({ d: 100 }, 0), 50); assert.ok(budget({ d: 100 }, 1, true) > 140);
});
test('打坏一台自动挑剩余装甲最多的一台；全毁后没有可换的', () => {
  const v = new Vitals(); v.hit(1, 60); assert.equal(v.hit(0, 500), 100); assert.ok(!v.alive(0)); assert.equal(v.next(0), 2); v.hit(2, 100); assert.equal(v.next(2), 1); v.hit(1, 100); assert.equal(v.next(1), -1); assert.equal(v.lost, 3); assert.equal(v.taken, 300);
});
test('坐板凳会修复，但毁掉的机体不会复活，也不超过上限', () => {
  const v = new Vitals(); v.hit(0, 100); v.hit(1, 50); for (let i = 0; i < 200; i++) v.rest(2, 1); assert.equal(v.hp[0], 0); assert.equal(v.hp[1], 100); v.raise(40); assert.deepEqual(v.hp, [0, 140, 140]);
});
test('三选一：不重复、不出已有的，至少各有一张招式和通用强化', () => {
  const r = rng(3); for (let i = 0; i < 400; i++) { const own = UPS.filter(() => r() < 0.2).map((u) => u.id).slice(0, 3), c = draft(UPS, own, r); assert.equal(c.length, 3); assert.equal(new Set(c.map((x) => x.id)).size, 3); assert.ok(c.every((x) => !own.includes(x.id))); assert.ok(c.some((x) => x.slot) && c.some((x) => !x.slot)); }
  assert.equal(draft(UPS, UPS.map((u) => u.id)).length, 0);
});
test('每张强化对三台机体都有名字和说明', () => { for (const u of UPS) { assert.equal(u.name.length, 3); assert.equal(u.text.length, 3); assert.ok(u.name.every(Boolean) && u.text.every(Boolean)); } });
test('结算：打得越好评级越高，没打赢最多 B', () => {
  const g = (o) => settle({ win: true, sites: 3, left: 100, lost: 1, taken: 200, rank: 4, dodges: 4, ...o }); assert.ok(g({}).grade >= 3); assert.equal(g({ left: 240, lost: 0, taken: 20, rank: 6, dodges: 9 }).letter, 'SSS'); assert.ok(g({ win: false }).grade <= 2); assert.equal(settle({ win: false, sites: 0, left: 0, lost: 3, taken: 300, rank: 0 }).letter, 'D'); const s = g({}); assert.equal(s.total, s.rows.reduce((a, b) => a + b[1], 0));
});
test('纪录：保留最好成绩和最快通关；存储坏掉时不报错', () => {
  let [r, up] = merge(blank(), { total: 9000, grade: 3, win: true, time: 600 }); assert.ok(up); [r, up] = merge(r, { total: 5000, grade: 1, win: false, time: 200 }); assert.ok(!up); assert.deepEqual(r, { runs: 2, wins: 1, best: 9000, grade: 3, time: 600 }); [r] = merge(r, { total: 9500, grade: 4, win: true, time: 500 }); assert.equal(r.time, 500);
  const m = new Map(), st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; assert.ok(saveRecord(r, st)); assert.deepEqual(loadRecord(st), r); m.set('duanqiong-record', '{坏'); assert.deepEqual(loadRecord(st), blank()); assert.equal(saveRecord(r, { setItem() { throw new Error('满'); } }), false);
});
test('太阳随时间下沉，时间走完时接近海平线', () => { assert.deepEqual(sky(SUNSET), [0, 0]); const [a, n] = sky(0); assert.ok(a > 0.8 && n < 0.3); assert.equal(clock(61), '1:01'); assert.equal(clock(-3), '0:00'); });
test('选白天开局：前一半是大白天，剩一分半时正好落到黄昏，中途只降不升', () => { assert.equal(daylight(SUNSET), 1); assert.equal(daylight(240), 1); assert.equal(daylight(90), 0); assert.equal(daylight(0), 0); let p = 1; for (let l = SUNSET; l >= 0; l -= 5) { const v = daylight(l); assert.ok(v <= p + 1e-9 && v >= 0); p = v; } });
