// 上下文混合压缩：十来个不同长度的上下文各猜一次下一个比特，按谁最近猜得准加权，再做算术编码。比 gzip 小三成多，解 1MB 约一秒。
// 编码和解码共用同一个函数，保证两边每一步都一致；只用加减乘除，对数和指数查表，不同浏览器算出来也一样。
// data：解码时是压缩后的字节，编码时是原文；n：原文长度；enc：是否编码。返回结果字节。
// tick：可选，每处理 32K 报一次进度
export function cm(data, n, enc, tick) {
  const NC = 11, SZ = 22, MASK = (1 << SZ) - 1, T = Array.from({ length: NC }, () => new Uint16Array(1 << SZ).fill(32768 & 0xfff0)), NI = NC * 2 + 2;
  // ln(p/(1-p)) 和它的反函数，用级数算表
  const ln = (x) => { let k = 0; while (x > 1.5) { x /= 2; k++; } while (x < 0.75) { x *= 2; k--; } const y = (x - 1) / (x + 1), z = y * y; let s = 0, t = y; for (let i = 1; i < 30; i += 2) { s += t / i; t *= z; } return 2 * s + k * 0.6931471805599453; };
  const ST = new Float32Array(4096), SQ = new Float32Array(4097), RT = new Float32Array(16); for (let i = 0; i < 4096; i++) ST[i] = ln((i + 0.5) / (4095.5 - i)); for (let i = 0; i <= 4096; i++) { const x = (i - 2048) / 170; let a = Math.abs(x) / 1024, e = 1 + a + a * a / 2 + a * a * a / 6; for (let k = 0; k < 10; k++) e *= e; SQ[i] = x < 0 ? 1 / (1 + e) : e / (1 + e); } for (let i = 0; i < 16; i++) RT[i] = Math.max(1 / (i + 1.6), 1 / 62);
  const sq = (x) => { x = x * 170 + 2048; if (x < 0) x = 0; else if (x > 4095.99) x = 4095.99; const i = x | 0, f = x - i; return SQ[i] + (SQ[i + 1] - SQ[i]) * f; };
  const W = new Float32Array(NI * 256 * 3).fill(0.17), W2 = new Float32Array(NI * 256).fill(0.17), X = new Float32Array(NI), H = new Uint32Array(NC), I = new Uint32Array(NC), A1 = new Float32Array(65536 * 33), out = enc ? new Uint8Array(n + 65536) : new Uint8Array(n), src = enc ? data : out, MH = new Int32Array(1 << 20).fill(-1), ML = new Uint16Array(64 * 2).fill(32768); for (let c = 0; c < 65536; c++) for (let j = 0; j < 33; j++) A1[c * 33 + j] = sq((j - 16) / 2);
  let lo = 0, hi = 0xffffffff, x = 0, ip = 0, op = 0, mp = -1, ml = 0, word = 0, word2 = 0, br = 0; if (!enc) for (let i = 0; i < 4; i++) x = (x << 8 | data[ip++]) >>> 0;
  for (let i = 0; i < n; i++) {
    if (tick && !(i & 32767)) tick(i / n);
    const c1 = i > 0 ? src[i - 1] : 0, c2 = i > 1 ? src[i - 2] : 0, c3 = i > 2 ? src[i - 3] : 0, c4 = i > 3 ? src[i - 4] : 0, c5 = i > 4 ? src[i - 5] : 0, c6 = i > 5 ? src[i - 6] : 0;
    const al = c1 > 47 && c1 < 58 || c1 > 64 && c1 < 91 || c1 > 96 && c1 < 123 || c1 === 95 || c1 === 36 || c1 > 127; if (al) word = Math.imul(word + c1 + 1, 0x2F0B4C47); else if (word) { word2 = word; word = 0; }
    const h2 = c1 | c2 << 8, h4 = (h2 | c3 << 16 | c4 << 24) >>> 0, M = (a, b) => { a = Math.imul(a ^ b, 0x9E3779B1); return (a ^ a >>> 15) >>> 0; };
    H[0] = 0; H[1] = M(c1, 1); H[2] = M(h2, 2); H[3] = M(h2 | c3 << 16, 3); H[4] = M(h4, 4); H[5] = M(M(h4, c5), 5); H[6] = M(M(h4, c5 | c6 << 8), 6); H[7] = M(word, 7 + c1 * 512); H[8] = M(M(word, word2), 8 + c1 * 256); H[9] = M(M(h4, c5 | c6 << 8 | (i > 6 ? src[i - 7] : 0) << 16), i > 7 ? src[i - 8] : 9); H[10] = M(c2 | c3 << 8, 10 + (al ? 1 : 0) * 64);
    // 找上一次出现同样 6 个字节的地方，猜接下来会一样
    if (mp >= 0 && src[mp] === c1 && ml) { mp++; if (ml < 63) ml++; } else { ml = 0; mp = -1; } if (i > 5) { const h = M(M(h4, c5), c6) >>> 12; if (!ml) { mp = MH[h]; if (mp >= 0) { while (ml < 63 && mp - ml > 0 && src[mp - ml - 1] === src[i - ml - 1]) ml++; if (ml < 5) { ml = 0; mp = -1; } } } MH[h] = i; }
    const pb = ml ? src[mp] : 0; let c0 = 1, by = enc ? src[i] : 0; const s1 = c1;
    for (let b = 7; b >= 0; b--) {
      for (let k = 0; k < NC; k++) { let h = Math.imul(H[k] + Math.imul(c0, 0x2545F491) | 0, 0x9E3779B1); h ^= h >>> 13; const j = I[k] = h & MASK, v = T[k][j], q = v & 15, s = ST[v >>> 4]; X[k * 2] = s; X[k * 2 + 1] = (((v >>> 4) - 2048) / 1024) * (q > 7 ? 1.4 : q * 0.2); }
      const good = ml && ((pb | 256) >>> (b + 1)) === c0, mb = pb >>> b & 1; let mj = 0; if (good) { mj = (ml > 31 ? 32 + (ml - 31 >> 2) : ml) * 2; const p = ML[mj], s = ST[p >>> 4]; X[NC * 2] = mb ? s : -s; X[NC * 2 + 1] = 0; } else X[NC * 2] = X[NC * 2 + 1] = 0; X[NC * 2 + 1] = 0.3;
      const w0 = (good ? ml > 24 ? 2 : 1 : 0) * 256 * NI + c0 * NI, w1 = s1 * NI; let d0 = 0, d1 = 0; for (let k = 0; k < NI; k++) { d0 += W[w0 + k] * X[k]; d1 += W2[w1 + k] * X[k]; }
      const p0 = sq(d0), p1 = sq(d1), pm = sq((d0 + d1) / 2); let sx = (d0 + d1) / 4 * 2; if (sx < -7.99) sx = -7.99; else if (sx > 7.99) sx = 7.99; const sj = (sx + 8) * 2, si = sj | 0, sf = sj - si, a0 = ((c0 | c1 << 8) & 65535) * 33 + si, pa = A1[a0] * (1 - sf) + A1[a0 + 1] * sf; let p = (pm + pa) / 2, P = Math.floor(p * 65536); if (P < 24) P = 24; else if (P > 65512) P = 65512;
      const mid = lo + Math.floor((hi - lo) / 65536) * P + Math.floor((hi - lo) % 65536 * P / 65536); let bit; if (enc) bit = by >>> b & 1; else bit = x <= mid ? 1 : 0; if (bit) hi = mid; else lo = mid + 1;
      while ((lo ^ hi) >>> 24 === 0) { if (enc) out[op++] = hi >>> 24; else x = (x << 8 | (data[ip++] || 0)) >>> 0; lo = lo << 8 >>> 0; hi = (hi << 8 | 255) >>> 0; }
      const e0 = (bit - p0) * 0.022, e1 = (bit - p1) * 0.012; for (let k = 0; k < NI; k++) { W[w0 + k] += e0 * X[k]; W2[w1 + k] += e1 * X[k]; } A1[a0] += (bit - A1[a0]) * 0.02 * (1 - sf); A1[a0 + 1] += (bit - A1[a0 + 1]) * 0.02 * sf;
      for (let k = 0; k < NC; k++) { const t = T[k], j = I[k], v = t[j], q = v & 15; let r = v >>> 4; r += ((bit ? 4095 : 0) - r) * RT[q]; r = r < 1 ? 1 : r > 4094 ? 4094 : r + 0.5 | 0; t[j] = r << 4 | (q < 15 ? q + 1 : 15); }
      if (good) { const hit = mb === bit, v = ML[mj]; ML[mj] = v + ((hit ? 65535 : 0) - v) / 64; } c0 = c0 << 1 | bit;
    }
    if (!enc) out[i] = c0 & 255;
  }
  if (enc) { for (let i = 0; i < 4; i++) { out[op++] = hi >>> 24; hi = hi << 8 >>> 0; } return out.slice(0, op); } return out;
}
