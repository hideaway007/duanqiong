// 一局的规则：计时、装甲、受伤上限、强化抽取、评级。纯逻辑，不依赖渲染，可以直接测试。
export const SUNSET = 420, ARMOR = 100;
export const GRADES = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];

// 每台机体的招式表，顺序同机体：cd 冷却秒数；d 是蓄满并全部命中时的总伤害（界面显示乘 10）；h 是单次命中的换算系数，由实测标定。
// 伤害按难度给：自动追踪、随手能放的低，要蓄力、要预判、出手慢的高。
export const SKILLS = [
  { bolt: { d: 15, h: 1 }, missile: { cd: 7, d: 60, h: 4 }, wave: { cd: 9, d: 85, h: 0.8 }, cannon: { cd: 13, d: 140, h: 10.5 }, meteor: { cd: 20, d: 230, h: 2.5 }, ult: { d: 330, h: 5 } },
  { bolt: { d: 15, h: 1 }, missile: { cd: 6, d: 50, h: 3.3 }, wave: { cd: 10, d: 100, h: 0.75 }, cannon: { cd: 14, d: 135, h: 1.1 }, meteor: { cd: 18, d: 200, h: 5.5 }, ult: { d: 310, h: 4 } },
  { bolt: { d: 16, h: 1 }, missile: { cd: 8, d: 65, h: 7.5 }, wave: { cd: 8, d: 75, h: 0.2 }, cannon: { cd: 15, d: 180, h: 3 }, meteor: { cd: 20, d: 215, h: 15.5 }, ult: { d: 350, h: 3 } },
];
// 自由飞行没有强化和敌人，冷却保持很短
export const FREE = [{ missile: 0, wave: 1.2, cannon: 1.6, meteor: 6 }, { missile: 0, wave: 0.9, cannon: 1.6, meteor: 6 }, { missile: 0, wave: 0.55, cannon: 0, meteor: 5 }];
// 一次出招能打出的总伤害：没蓄满打折，强化过的招式加成
export const budget = (sk, charge = 1, up = false) => sk.d * (0.5 + 0.5 * charge) * (up ? 1.45 : 1);

// 敌人身上的伤害额度：普攻按时间恢复，招式每放一次补满一次。同一招打中很多下也不会超过它的总伤害，也不随帧率变化
export class Soak {
  constructor() { this.b = { bolt: 12, chain: 10 }; }
  tick(dt, rate = 15, up = {}) { const m = up.bolt ? 1.5 : 1; this.b.bolt = Math.min(12 * m, this.b.bolt + rate * m * dt); this.b.chain = Math.min(10, this.b.chain + 4 * dt); }
  load(kind, d) { this.b[kind] = d; }
  take(kind, d) { const k = this.b[kind] === undefined ? 'chain' : kind, v = Math.max(0, Math.min(d, this.b[k])); this.b[k] -= v; return v; }
}

// 三台机体各有装甲，打坏一台换下一台；没上场的慢慢修复
export class Vitals {
  constructor(n = 3, max = ARMOR) { this.n = n; this.max = max; this.hp = Array(n).fill(max); this.taken = 0; }
  alive(i) { return this.hp[i] > 0; }
  hit(i, d) { if (!this.alive(i)) return 0; const v = Math.min(this.hp[i], d); this.hp[i] -= v; this.taken += v; if (this.hp[i] < 0.01) this.hp[i] = 0; return v; }
  heal(i, d) { if (this.alive(i)) this.hp[i] = Math.min(this.max, this.hp[i] + d); }
  rest(active, dt, rate = 0.4) { for (let i = 0; i < this.n; i++) if (i !== active) this.heal(i, rate * dt); }
  raise(d) { this.max += d; for (let i = 0; i < this.n; i++) if (this.alive(i)) this.hp[i] = this.max; }
  next(i) { let b = -1; for (let k = 1; k < this.n; k++) { const j = (i + k) % this.n; if (this.alive(j) && (b < 0 || this.hp[j] > this.hp[b])) b = j; } return b; }
  get lost() { return this.hp.filter((h) => h <= 0).length; }
}

// 太阳高度：left 为剩余秒数。返回 [太阳下沉 0..1, 入夜 0..1]，下沉到 1 时正好碰到海平线
export const sky = (left, total = SUNSET) => { const k = 1 - Math.max(0, Math.min(1, left / total)); return [k * 0.86, k * k * 0.16]; };
// 选了白天开局时，太阳还有多高：1 是大白天，0 是黄昏。前一半时间都是白天，剩一分半时落到黄昏，之后和黄昏开局一样
export const daylight = (left) => { const k = Math.max(0, Math.min(1, (left - 90) / 140)); return k * k * (3 - 2 * k); };
export const clock = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 三选一：不重复、不给已有的；至少一张招式强化、一张通用强化，保证每次都有不同方向可选
export function draft(pool, owned, rnd = Math.random, n = 3) {
  const L = pool.filter((c) => !owned.includes(c.id)), take = (f) => { const q = L.filter(f); if (!q.length) return null; const c = q[Math.min(q.length - 1, (rnd() * q.length) | 0)]; L.splice(L.indexOf(c), 1); return c; }, out = [take((c) => c.slot), take((c) => !c.slot)].filter(Boolean);
  while (out.length < n && L.length) out.push(take(() => true)); return out.sort((a, b) => pool.indexOf(a) - pool.indexOf(b));
}

// 结算：各项得分和评级。没打赢最多到 B
export function settle({ win, sites, left, lost, taken, rank, dodges = 0 }) {
  const rows = [['攻破巢穴', sites * 1000], ['击沉沧溟', win ? 3000 : 0], ['剩余日照', Math.round(sites >= 3 ? left * 8 : 0)], ['完好机体', Math.max(0, 3 - lost) * 800], ['少受伤害', Math.round(Math.max(0, 1500 - taken * 3))], ['极限闪避', Math.min(12, dodges) * 100], ['最高连段', rank * 100]], total = rows.reduce((s, r) => s + r[1], 0);
  const TH = [0, 3500, 6000, 8200, 9800, 11400, 12600]; let g = 0; while (g < 6 && total >= TH[g + 1]) g++; if (!win) g = Math.min(g, 2); return { rows, total, grade: g, letter: GRADES[g] };
}

const KEY = 'duanqiong-record';
export const blank = () => ({ runs: 0, wins: 0, best: 0, grade: -1, time: 0 });
// 合并一局的成绩，返回 [新纪录表, 是否破纪录]
export function merge(rec, r) { const o = { ...blank(), ...rec }, up = r.total > o.best; return [{ runs: o.runs + 1, wins: o.wins + (r.win ? 1 : 0), best: Math.max(o.best, r.total), grade: Math.max(o.grade, r.grade), time: r.win ? (o.time ? Math.min(o.time, r.time) : r.time) : o.time }, up]; }
export function loadRecord(st = globalThis.localStorage) { try { return { ...blank(), ...JSON.parse(st.getItem(KEY) || '{}') }; } catch { return blank(); } }
export function saveRecord(r, st = globalThis.localStorage) { try { st.setItem(KEY, JSON.stringify(r)); return true; } catch { return false; } }
