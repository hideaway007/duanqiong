// 评分与能量：纯逻辑，不依赖渲染。重复用同一招收益递减，换招和连续破坏收益高。
export const RANKS = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
export const RANK_NAMES = ['热机', '起势', '破阵', '凌空', '断岳', '裂天', '断穹'];
const TH = [0, 160, 440, 860, 1450, 2250, 3200], MAX = 3700;

export class Style {
  constructor() { this.eK = 1; this.reset(); this.best = 0; this.bestRank = 0; }
  reset() { this.v = 0; this.score = 0; this.hits = 0; this.idle = 99; this.recent = []; this.energy = 35; this.rank = 0; this.lastMove = ''; }
  freshness(kind) { const n = this.recent.filter((k) => k === kind).length; return [1.35, 1, 0.75, 0.55, 0.4, 0.3][Math.min(5, n)]; }
  // 每次出招登记一次，用来计算招式新鲜度
  move(kind) { this.recent.push(kind); if (this.recent.length > 6) this.recent.shift(); this.lastMove = kind; }
  // 破坏产生的收益；大量同时破坏按平方根压缩，避免一招直接满级
  gain(kind, amount) {
    const f = this.freshness(kind), g = Math.sqrt(amount) * 3.2 * f;
    this.v = Math.min(MAX, this.v + g); this.hits += Math.max(1, Math.round(amount)); this.idle = 0;
    this.score += Math.round(amount * 10 * (1 + this.rank * 0.5) * f); if (kind !== 'ult') this.energy = Math.min(100, this.energy + Math.sqrt(amount) * 0.16 * this.eK);
    this.best = Math.max(this.best, this.score); return g;
  }
  update(dt) {
    this.idle += dt; if (this.idle > 3.6) this.hits = 0;
    if (this.idle > 0.9) this.v = Math.max(0, this.v - (26 + this.rank * 30) * dt);
    this.energy = Math.min(100, this.energy + dt * 0.35 * this.eK);
    let r = 0; while (r < RANKS.length - 1 && this.v >= TH[r + 1]) r++;
    const up = r > this.rank; this.rank = r; this.bestRank = Math.max(this.bestRank, r); return up;
  }
  get progress() { const lo = TH[this.rank], hi = TH[this.rank + 1] ?? MAX; return Math.min(1, (this.v - lo) / (hi - lo)); }
}
