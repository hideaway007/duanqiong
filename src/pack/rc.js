// 自适应区间编码：每个判断都带一个「上下文」，边用边学它更常是 0 还是 1，越可预测越省。
// 同一段读写代码既能编码也能解码：编码时传入数值，解码时忽略传入值、返回读到的值，两边不会对不上。
export const ctx = (n) => new Uint16Array(n * 2).fill(32768);
export class RC {
  constructor(buf) { this.enc = !buf; this.lo = 0; this.hi = 0xffffffff; this.p = 0; this.b = buf || []; this.x = 0; if (buf) for (let i = 0; i < 4; i++) this.x = (this.x << 8 | buf[this.p++]) >>> 0; }
  raw16(p, b) { const { lo, hi } = this, r = hi - lo, mid = lo + Math.floor(r / 65536) * p + ((r % 65536) * p / 65536 | 0); if (!this.enc) b = this.x <= mid ? 1 : 0; if (b) this.hi = mid; else this.lo = mid + 1; while ((this.lo ^ this.hi) >>> 24 === 0) { if (this.enc) this.b.push(this.hi >>> 24); else this.x = (this.x << 8 | (this.b[this.p++] || 0)) >>> 0; this.lo = this.lo << 8 >>> 0; this.hi = (this.hi << 8 | 255) >>> 0; } return b; }
  // 一快一慢两个估计取平均
  bit(P, i, b) { i *= 2; let p = P[i] + P[i + 1] >>> 1; p = p < 64 ? 64 : p > 65472 ? 65472 : p; b = this.raw16(p, b ? 1 : 0); if (b) { P[i] += 65535 - P[i] >> 4; P[i + 1] += 65535 - P[i + 1] >> 7; } else { P[i] -= P[i] >> 4; P[i + 1] -= P[i + 1] >> 7; } return b; }
  bits(n, v = 0) { let r = 0; for (let k = n - 1; k >= 0; k--) r = r * 2 + this.raw16(32768, Math.floor(v / 2 ** k) & 1); return r; }
  // n 位的数，逐位走一棵树；占 2^n 个上下文
  tree(P, at, n, v) { let m = 1; for (let k = n - 1; k >= 0; k--) m = m * 2 + this.bit(P, at + m, v >> k & 1); return m - (1 << n); }
  // 不限大小的非负数：先编位数，再编尾数；占 24 + 24*4 = 120 个上下文
  num(P, at, v) { const L = this.enc ? 32 - Math.clz32(v + 1) - 1 : 0; let n = 0; while (this.bit(P, at + Math.min(n, 23), n < L)) n++; let r = 1; for (let k = n - 1; k >= 0; k--) { const t = n - 1 - k, b = (v + 1) >> k & 1; r = r * 2 + (t < 2 ? this.bit(P, at + 24 + Math.min(n, 23) * 4 + (t ? 1 + (r & 1) : 0), b) : this.raw16(32768, b)); } return r - 1; }
  // 有正负的数；占 121 个上下文
  int(P, at, v) { const m = this.num(P, at + 1, Math.abs(v)); return m && this.bit(P, at, v < 0) ? -m : m; }
  end() { for (let i = 0; i < 4; i++) { this.b.push(this.hi >>> 24); this.hi = this.hi << 8 >>> 0; } return Uint8Array.from(this.b); }
}
