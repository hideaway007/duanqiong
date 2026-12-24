// 可破坏的东京。完好的楼只画一个盒子；被击中时才换成 7~9 米一格的结构，能打穿、失去支撑后倒塌、压垮邻楼。
import * as THREE from 'three';
import { pbr, depthMat, G } from '../gfx/core.js';
import { FACADE } from './facade.js';
import { TOUCH } from '../device.js';
import { LIMITS } from '../config.js';
import { rng, clamp, rand, TAU } from '../util.js';

const CH = 600, HC = 48, GRAV = 21;
const HULL_V = /* glsl */`
attribute vec4 iA, iB, iC, iD; varying vec3 vL, vN0; flat varying vec4 fA, fB, fC;`;
const HULL_N = /* glsl */`
float rh = iC.y; { vec3 n = normal; if(abs(n.x) > 0.5 && n.y > 0.5) n = rh > 0.05 ? normalize(vec3(sign(n.x)*rh, iB.x*0.5, 0.0)) : vec3(0.0,1.0,0.0); vN0 = n; objectNormal = vec3(n.x*iB.z - n.z*iB.w, n.y, n.x*iB.w + n.z*iB.z); }`;
const HULL_M = /* glsl */`
{ float ridge = step(1.5, position.y); vec2 lx = mix(iD.xz, iD.yw, position.xz + 0.5)*iB.xy; float y = min(position.y, 1.0)*iA.w + ridge*rh; vL = vec3(lx.x, y, lx.y); fA = iA; fB = iB; fC = iC; transformed = iC.z < -0.5 ? vec3(0.0) : vec3(iA.x + lx.x*iB.z - lx.y*iB.w, y + iA.z, iA.y + lx.x*iB.w + lx.y*iB.z); }`;
const CELL_V = /* glsl */`
attribute vec4 aP, aQ; uniform sampler2D uTab, uGrp; varying vec3 vL, vN0; flat varying vec4 fA, fB, fC; flat varying float fExt, fChar; float h1(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 qr(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`;
const CELL_N = /* glsl */`
int sl = int(aP.w + 0.5); vec4 tA = texelFetch(uTab, ivec2(0, sl), 0), tB = texelFetch(uTab, ivec2(1, sl), 0), tC = texelFetch(uTab, ivec2(2, sl), 0), tD = texelFetch(uTab, ivec2(3, sl), 0); int gi = int(aQ.x + 0.5); vec4 gq = texelFetch(uGrp, ivec2(0, gi), 0), gt = texelFetch(uGrp, ivec2(1, gi), 0);
float bit = normal.x > 0.5 ? 1.0 : normal.x < -0.5 ? 2.0 : normal.y > 0.5 ? 4.0 : normal.y < -0.5 ? 8.0 : normal.z > 0.5 ? 16.0 : 32.0; float open = mod(floor(aQ.y/64.0/bit + 0.001), 2.0); fExt = mod(floor(aQ.y/bit + 0.001), 2.0); fChar = aQ.w; vN0 = normal; objectNormal = qr(gq, vec3(normal.x*tB.z - normal.z*tB.w, normal.y, normal.x*tB.w + normal.z*tB.z));`;
const CELL_M = /* glsl */`
{ vec3 l = aP.xyz + position*tD.xyz; float cb = (position.x > 0.0 ? 1.0 : 0.0) + (position.y > 0.0 ? 2.0 : 0.0) + (position.z > 0.0 ? 4.0 : 0.0); float br = mod(floor(aQ.z/exp2(cb) + 0.001), 2.0); vec3 k = floor(l*4.0 + 0.5); l += br*(vec3(h1(k), h1(k + 7.3), h1(k + 3.1)) - 0.5)*tD.xyz*vec3(0.72, 0.62, 0.72);
  vL = l; fA = tA; fB = tB; fC = tC; vec3 w = vec3(tA.x + l.x*tB.z - l.z*tB.w, l.y + tA.z, tA.y + l.x*tB.w + l.z*tB.z); transformed = open < 0.5 ? vec3(0.0) : qr(gq, w) + gt.xyz; }`;
const FRAG_P = `varying vec3 vL, vN0; flat varying vec4 fA, fB, fC;\n${FACADE}`;
const fragMain = (cell, cut) => /* glsl */`
{ ${cut ? `{ vec3 ca = uPlayer - cameraPosition; float L = length(ca); vec3 cd = ca/L, rp = vWP - cameraPosition; float tt = clamp(dot(rp, cd), 0.0, max(L - 7.0, 0.0)); if(smoothstep(5.0, 10.0, length(rp - cd*tt))*smoothstep(1.5, 7.0, length(rp)) < bayer(gl_FragCoord.xy)) discard; }` : ''}
  vec3 rw = normalize(vWP - cameraPosition); vec3 rl = vec3(rw.x*fB.z + rw.z*fB.w, rw.y, -rw.x*fB.w + rw.z*fB.z); float dist = length(vWP - cameraPosition); float px = clamp(max(length(dFdx(vL)), length(dFdy(vL))), 0.0, 60.0); float st = floor(fC.x + 0.001), sd = fract(fC.x);
  vec2 duv = (fA.xy*0.35 + vWP.xz*0.65)*uDmgR.xy + uDmgR.zw; vec4 dm = texture2D(uDmg, duv); float brk = ${cell ? 'max(dm.g, fChar)' : 'dm.g'}; Surf S;
  ${cell ? 'if(fExt < 0.5) S = wreck(vL, vN0, rl, fA.w, st, sd, px, exp(-max(0.0, uTime - fC.w)*0.10)*smoothstep(0.1, 0.5, fChar)); else' : ''} if(st > 5.5) S = deckS(vL, vN0, fB.xy, st, vL.z + fC.z, px); else if(vN0.y > 0.3) S = roofS(vL, fB.xy, fA.w, st, sd, px, ${cell ? '0.0' : 'fC.y'}); else S = facade(vL, vN0, rl, fB.xy, fA.w, st, sd, fC.z, fract(sd*57.0), brk, px);
  ${cell ? 'if(fExt > 0.5)' : ''} S.e *= 1.0 - 0.94*uDay;
  S.a *= 1.0 + uDay*(1.0 - S.m)*smoothstep(0.04, 0.14, dot(S.a, vec3(0.333)))*0.55;
  float so = smoothstep(0.15, 0.75, ${cell ? 'max(dm.r*0.8, fChar)' : 'dm.r*0.8'} + (texture2D(uNoise, vL.xz*0.05 + vL.y*0.04).r - 0.5)*0.5); S.a = mix(S.a, vec3(0.018,0.016,0.015), so*0.8); S.e *= 1.0 - so*0.8*${cell ? 'fExt' : '1.0'}; S.r = mix(S.r, 0.95, so); S.m *= 1.0 - so;
  diffuseColor.rgb = S.a; mR = S.r; mM = S.m; mAO = S.ao; mE = S.e; vec3 T = abs(vN0.x) > abs(vN0.z) ? vec3(-fB.w, 0.0, fB.z) : vec3(fB.z, 0.0, fB.w); mN = mat3(viewMatrix)*(T*S.n.x + vec3(0.0, S.n.y, 0.0)); }`;

function hullGeo() { // 四面墙 + 双坡屋顶（平屋顶时坡高为 0），没有底面
  const p = [], n = [], quad = (a, b, c, d, N) => { for (const v of [a, b, c, a, c, d]) { p.push(...v); n.push(...N); } }, h = 0.5;
  quad([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], [1, 0, 0]); quad([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], [-1, 0, 0]); quad([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], [0, 0, 1]); quad([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], [0, 0, -1]);
  quad([h, 1, h], [h, 1, -h], [0, 2, -h], [0, 2, h], [1, 1, 0]); quad([-h, 1, -h], [-h, 1, h], [0, 2, h], [0, 2, -h], [-1, 1, 0]);
  for (const [s, N] of [[1, [0, 0, 1]], [-1, [0, 0, -1]]]) { const t = [[-h * s, 1, h * s], [h * s, 1, h * s], [0, 2, h * s]]; for (const v of t) { p.push(...v); n.push(...N); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}

export class City {
  constructor(scene, M, fx, extra = [], stream = TOUCH) {
    this.M = M; this.fx = fx; this.kills = 0; this.now = 0; this.onScore = null; this.onCollapse = null; this.groups = []; this.active = []; this.attach = new Map(); this.budget = { debris: 60, puff: 30 };
    this.collect(extra); this.hash(); this.buildHulls(scene, stream); this.buildCells(scene);
  }

  // ---------- 汇总所有建筑（真实、镜像延伸、高架构件） ----------
  collect(extra) {
    const { M } = this, B = M.b, r = rng(5), cap = B.n * 2 + extra.length + 1000; const F = () => new Float32Array(cap); const o = this.o = { x: F(), z: F(), c: F(), s: F(), w: F(), d: F(), h: F(), y: F(), sty: F(), rh: F(), busy: F(), st: new Uint8Array(cap), mk: new Int32Array(cap).fill(-1) }; this.masks = []; let n = 0; const mids = new Map();
    const put = (i, ax, az) => {
      let x = B.x[i], z = B.z[i]; const w = B.w[i], d = B.d[i], h = B.h[i], a = B.r[i]; if (ax) x = 2 * ax * M.HX - x; if (az) z = 2 * az * M.HZ - z; if (ax || az) { if (Math.abs(x) > M.X || Math.abs(z) > M.Z) return; if (h < 9 && w * d < 75) return; }
      const flip = (!!ax) !== (!!az), k = n++; let c = Math.cos(a), s = flip ? -Math.sin(a) : Math.sin(a), W = w, D = d; const A = w * d, u = r(), bz = M.busy(x, z), m = M.masks.get(i); let st;
      if (h >= 58) st = u < 0.58 ? 0 : u < 0.80 ? 1 : 2; else if (h >= 20) st = A > 900 ? (u < 0.36 ? 0 : u < 0.74 ? 1 : 2) : u < 0.10 ? 0 : u < 0.34 ? 1 : u < 0.66 ? 2 : 3; else if (h >= 9.6) st = A > 1500 ? 1 : u < 0.5 - bz * 0.42 ? 2 : 3; else st = A < 190 ? 4 : A < 700 ? (u < 0.4 ? 4 : 3) : 1;
      if (st === 4 && bz > 0.55 && u > 0.3) st = 3;
      let rh = 0, H = h; if (st === 4 && !m && u < 0.85) { if (W > D) { [W, D] = [D, W]; const t = c; c = -s; s = t; } rh = Math.min(3.2, W * 0.24); H = Math.max(2.6, h - rh * 0.8); }
      o.x[k] = x; o.z[k] = z; o.c[k] = c; o.s[k] = s; o.w[k] = W; o.d[k] = D; o.h[k] = H; o.y[k] = 0; o.sty[k] = st + 0.01 + r() * 0.98; o.rh[k] = rh; o.busy[k] = bz;
      if (m) { const key = i * 4 + (ax ? 1 : 0) + (az ? 2 : 0); let q = mids.get(key); if (q === undefined) { const rows = (az ? m.rows.slice().reverse() : m.rows).map((b) => { if (!ax) return b; let t = 0; for (let j = 0; j < m.nx; j++) if (b >> j & 1) t |= 1 << (m.nx - 1 - j); return t; }); q = this.masks.push({ nx: m.nx, nz: m.nz, rows }) - 1; mids.set(key, q); } o.mk[k] = q; }
    };
    const MX = M.HX - 2400, MZ = M.HZ - 2400; for (let i = 0; i < B.n; i++) { put(i, 0, 0); const ax = B.x[i] > MX ? 1 : B.x[i] < -MX ? -1 : 0, az = B.z[i] > MZ ? 1 : B.z[i] < -MZ ? -1 : 0; if (ax) put(i, ax, 0); if (az) put(i, 0, az); if (ax && az) put(i, ax, az); }
    this.nReal = n; for (const e of extra) { const k = n++; o.x[k] = e.x; o.z[k] = e.z; o.c[k] = Math.cos(e.r); o.s[k] = Math.sin(e.r); o.w[k] = e.w; o.d[k] = e.d; o.h[k] = e.h; o.y[k] = e.y; o.sty[k] = e.st + 0.01 + r() * 0.98; o.rh[k] = 0; o.busy[k] = e.along || 0; } this.n = n;
  }
  hash() { // 空间网格索引（CSR）
    const { M, o, n } = this; this.gx = Math.ceil(2 * M.X / HC) + 2; this.gz = Math.ceil(2 * M.Z / HC) + 2; const N = this.gx * this.gz, cnt = new Uint32Array(N + 1); const each = (k, f) => { const ex = Math.abs(o.c[k]) * o.w[k] / 2 + Math.abs(o.s[k]) * o.d[k] / 2, ez = Math.abs(o.s[k]) * o.w[k] / 2 + Math.abs(o.c[k]) * o.d[k] / 2; const i0 = clamp(Math.floor((o.x[k] - ex + M.X) / HC), 0, this.gx - 1), i1 = clamp(Math.floor((o.x[k] + ex + M.X) / HC), 0, this.gx - 1), j0 = clamp(Math.floor((o.z[k] - ez + M.Z) / HC), 0, this.gz - 1), j1 = clamp(Math.floor((o.z[k] + ez + M.Z) / HC), 0, this.gz - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * this.gx + i); };
    for (let k = 0; k < n; k++) each(k, (c) => cnt[c + 1]++); for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i]; const at = cnt.slice(), idx = this.hi = new Uint32Array(cnt[N]); for (let k = 0; k < n; k++) each(k, (c) => { idx[at[c]++] = k; }); this.hs = cnt; this.mark = new Uint32Array(n); this.stamp = 0;
  }
  // 平面形状拆成若干矩形（单位：相对楼宽 -0.5..0.5）
  parts(k) { const q = this.o.mk[k]; if (q < 0) return null; const m = this.masks[q]; if (m.P !== undefined) return m.P; const { nx, nz } = m, g = m.rows.slice(), P = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (!(g[j] >> i & 1)) continue; let e = i; while (e + 1 < nx && g[j] >> (e + 1) & 1) e++; let bits = 0; for (let t = i; t <= e; t++) bits |= 1 << t; let f = j; while (f + 1 < nz && (g[f + 1] & bits) === bits) f++; for (let t = j; t <= f; t++) g[t] &= ~bits; P.push([i / nx - 0.5, (e + 1) / nx - 0.5, j / nz - 0.5, (f + 1) / nz - 0.5]); } return (m.P = P.length ? P : null); }

  buildHulls(scene, stream) {
    const { M, o, n } = this, random = rng(77); this.cx = Math.ceil(2 * M.X / CH); this.cz = Math.ceil(2 * M.Z / CH); const NC = this.cx * this.cz, keys = new Float64Array(n); this.chunkOf = new Uint16Array(n);
    for (let k = 0; k < n; k++) { const c = clamp(Math.floor((o.z[k] + M.Z) / CH), 0, this.cz - 1) * this.cx + clamp(Math.floor((o.x[k] + M.X) / CH), 0, this.cx - 1); this.chunkOf[k] = c; const v = k >= this.nReal ? 14000 : (o.h[k] + o.rh[k]) ** 2 * Math.sqrt(o.w[k] * o.d[k]); keys[k] = (c * 4096 + 4095 - Math.min(4095, Math.floor(Math.log2(v + 1) * 180))) * 1048576 + k; } keys.sort();
    this.is = new Int32Array(n); this.ic = new Uint8Array(n); const base = hullGeo(), opt = { key: 'hull', vertPars: HULL_V, vertNormal: HULL_N, vertMain: HULL_M, fragPars: FRAG_P, fragColor: fragMain(false, false) }; this.mFast = pbr(opt); this.mCut = pbr({ ...opt, key: 'hullcut', fragColor: fragMain(false, true) }); const dm = this.hDepth = depthMat({ key: 'hull', vertPars: HULL_V, vertNormal: HULL_N, vertMain: HULL_M });
    this.chunks = []; this.subs = new Map(); const A = [], Bq = [], C = [], D = []; let i = 0;
    this.instances = 0;
    // 手机先画原本可见的楼。完整碰撞索引从一开始就可用，飞近、传送或破坏时同步补齐。
    const build = (c, region, end = n) => {
      const full = !region || end === region.end;
      const r = region ? rng(77, region.offset) : random;
      if (region) i = region.start;
      A.length = Bq.length = C.length = D.length = 0; let m = 0; const L = { mid: 0, far: 0, vfar: 0 }, sub = []; let top = 30;
      const inst = (k, p, x = 0, z = 0, w = o.w[k], d = o.d[k], y = o.y[k], h = o.h[k], st = o.sty[k], rh = o.rh[k]) => { A.push(o.x[k] + x * o.c[k] - z * o.s[k], o.z[k] + x * o.s[k] + z * o.c[k], y, h); Bq.push(w, d, o.c[k], o.s[k]); C.push(st, rh, o.busy[k], 0); D.push(p[0], p[1], p[2], p[3]); return m++; };
      for (; i < end; i++) { const kk = keys[i], ck = Math.floor(kk / 1048576 / 4096); if (ck !== c) break; const k = kk % 1048576, ps = this.parts(k) || FULL; this.is[k] = m; this.ic[k] = ps.length; for (const p of ps) inst(k, p); top = Math.max(top, o.y[k] + o.h[k]); const v = (o.h[k] + o.rh[k]) ** 2 * Math.sqrt(o.w[k] * o.d[k]); if (k >= this.nReal || v > 700) L.mid = m; if (k >= this.nReal || v > 3800) L.far = m; if (v > 16000 && k < this.nReal) L.vfar = m;
        if (full && k < this.nReal && o.h[k] > 11 && o.sty[k] < 4) sub.push(k); }
      L.nb = m; if (!m) return;
      const prev = this.chunks[c];
      if (prev) { scene.remove(prev.mesh); prev.g.dispose(); this.instances -= prev.m; }
      for (const k of sub) { // 屋顶机房、冷却塔、广告架
        const s0 = m, mn = Math.min(o.w[k], o.d[k]), H = o.h[k]; if (mn < 6) continue; const P = this.parts(k), pick = () => { if (!P) return [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5]; const q = P[(r() * P.length) | 0]; return [(q[0] + q[1]) / 2, (q[2] + q[3]) / 2]; };
        if (H > 70 && !P) inst(k, FULL[0], 0, 0, o.w[k] * (0.55 + r() * 0.3), o.d[k] * (0.55 + r() * 0.3), H, 4 + r() * 6, 7.02 + r() * 0.9, 0); else { const [a, b] = pick(); inst(k, FULL[0], a * o.w[k], b * o.d[k], Math.max(3, mn * (0.22 + r() * 0.16)), Math.max(3, mn * (0.24 + r() * 0.2)), H, 2.6 + r() * 2.4, 7.02 + r() * 0.9, 0); }
        const ne = Math.min(5, (o.w[k] * o.d[k] / 260) | 0); for (let e = 0; e < ne; e++) { const [a, b] = pick(), sp = P ? 5 : 0; inst(k, FULL[0], a * o.w[k] + (r() - 0.5) * sp, b * o.d[k] + (r() - 0.5) * sp, 1.6 + r() * 3.6, 1.4 + r() * 2.2, H, 1.3 + r() * 1.8, 7.02 + r() * 0.9, 0); }
        this.subs.set(k, [s0, m - s0]); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal); const at = (nm, a) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(a), 4); g.setAttribute(nm, q); return q; }; at('iA', A); at('iB', Bq); const cA = at('iC', C); at('iD', D); g.instanceCount = m; this.instances += m;
      const x = ((c % this.cx) + 0.5) * CH - M.X, z = (((c / this.cx) | 0) + 0.5) * CH - M.Z, mesh = new THREE.Mesh(g, this.mFast); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, top / 2, z), Math.hypot(CH * 0.72, top / 2)); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = dm; mesh.matrixAutoUpdate = false; scene.add(mesh); const ck = this.chunks[c] = { mesh, g, cA, ...L, m, x, z, top, full, end }; mesh.onBeforeShadow = () => { ck.keep = g.instanceCount; g.instanceCount = Math.min(g.instanceCount, ck.nb); }; mesh.onAfterShadow = () => { g.instanceCount = ck.keep; }; // 屋顶小设备不参与投影
    };
    if (!stream) { for (let c = 0; c < NC; c++) build(c); return; }

    // 预先记录每个距离档的末尾与屋顶随机序列位置。装载次序不影响楼形和屋顶细节。
    const regions = this.regions = [];
    let offset = 0;
    for (let j = 0; j < n; j++) {
      const k = keys[j] % 1048576, c = this.chunkOf[k], h = o.h[k], area = o.w[k] * o.d[k];
      const v = (h + o.rh[k]) ** 2 * Math.sqrt(area);
      const region = regions[c] ??= {
        start: j, mid: j, far: j, vfar: j, top: 30, offset,
        x: (c % this.cx + 0.5) * CH - M.X, z: (Math.floor(c / this.cx) + 0.5) * CH - M.Z,
      };
      region.end = j + 1; region.top = Math.max(region.top, o.y[k] + h);
      if (k >= this.nReal || v > 700) region.mid = j + 1;
      if (k >= this.nReal || v > 3800) region.far = j + 1;
      if (k < this.nReal && v > 16000) region.vfar = j + 1;
      if (k < this.nReal && h > 11 && o.sty[k] < 4 && Math.min(o.w[k], o.d[k]) >= 6) {
        const mask = !!this.parts(k);
        offset += (mask ? 5 : h > 70 ? 4 : 6) + Math.min(5, Math.floor(area / 260)) * (mask ? 7 : 8);
      }
    }
    this.fillChunk = (c, end = regions[c].end) => {
      const region = regions[c], old = this.chunks[c];
      if (old?.full || end <= (old?.end ?? region.start)) return;
      build(c, region, old ? region.end : end);
    };
  }
  // 出生区域优先，其余街区在帧间分批完成。已经画出的远景始终使用原有距离档。
  streamAround(cam, q) {
    const regions = this.regions;
    let nearest, best = Infinity;
    for (let c = 0; c < regions.length; c++) {
      const region = regions[c];
      if (!region || this.chunks[c]?.full) continue;
      const dx = Math.max(0, Math.abs(cam.x - region.x) - CH / 2), dz = Math.max(0, Math.abs(cam.z - region.z) - CH / 2);
      const d = Math.hypot(dx, dz, Math.max(0, cam.y - region.top) * 0.8) / q;
      this.fillChunk(c, d < 1700 ? region.end : d < 3200 ? region.mid : d < 5600 ? region.far : region.vfar);
      if (!this.chunks[c]?.full && d < best) { best = d; nearest = c; }
    }
    if (nearest !== undefined) this.fillChunk(nearest);
    else { this.regions = null; this.fillChunk = null; }
  }
  hull(k, on) {
    const index = this.chunkOf[k];
    this.fillChunk?.(index);
    const c = this.chunks[index], a = c.cA, w = (s, n) => { for (let i = s; i < s + n; i++) a.array[i * 4 + 2] = on ? this.o.busy[k] : -1; a.addUpdateRange(s * 4, n * 4); a.needsUpdate = true; }; w(this.is[k], this.ic[k]); const s = this.subs.get(k); if (s) w(s[0], s[1]); const t = this.attach.get(k); if (t) for (const f of t) f(on); }

  // 按距离决定每个街区画多少栋：远处只画大楼；贴近镜头的街区用可镂空材质
  lod(cam, q = 1) {
    if (this.regions) this.streamAround(cam, q);
    for (const c of this.chunks) { if (!c) continue; const dx = Math.max(0, Math.abs(cam.x - c.x) - CH / 2), dz = Math.max(0, Math.abs(cam.z - c.z) - CH / 2), d = Math.hypot(dx, dz, Math.max(0, cam.y - c.top) * 0.8) / q; c.g.instanceCount = d < 620 ? c.m : d < 1700 ? c.nb : d < 3200 ? c.mid : d < 5600 ? c.far : c.vfar; c.mesh.visible = c.g.instanceCount > 0; c.mesh.material = dx < 90 && dz < 90 ? this.mCut : this.mFast; }
  }

  // ---------- 结构格子（只给受损的楼用） ----------
  buildCells(scene) {
    const N = LIMITS.cells, b = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal); const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.aP = at('aP'); this.aQ = at('aQ'); g.instanceCount = 0;
    const tx = (w, h) => { const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }; this.tab = tx(4, LIMITS.slots); this.grp = tx(2, LIMITS.groups); for (let i = 0; i < LIMITS.groups; i++) this.grp.image.data[i * 8 + 3] = 1;
    const u = { uTab: { value: this.tab }, uGrp: { value: this.grp } }, o = { key: 'cell', uniforms: u, vertPars: CELL_V, vertNormal: CELL_N, vertMain: CELL_M, fragPars: `${FRAG_P}\nflat varying float fExt, fChar;`, fragColor: fragMain(true, true) }; this.cm = new THREE.Mesh(g, pbr(o)); this.cm.customDepthMaterial = depthMat({ ...o, key: 'cell' }); this.cm.frustumCulled = false; this.cm.castShadow = this.cm.receiveShadow = true; this.cm.matrixAutoUpdate = false; scene.add(this.cm); this.cg = g;
    this.free = [[0, N]]; this.fs = Array.from({ length: LIMITS.slots }, (_, i) => LIMITS.slots - 1 - i); this.fg = Array.from({ length: LIMITS.groups - 1 }, (_, i) => LIMITS.groups - 1 - i); this.S = new Array(LIMITS.slots).fill(null); this.byB = new Map(); this.lo = 1e9; this.hiC = -1;
  }
  touch(i) { if (i < this.lo) this.lo = i; if (i > this.hiC) this.hiC = i; }
  alloc(n) { for (let i = 0; i < this.free.length; i++) { const f = this.free[i]; if (f[1] >= n) { const s = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); return s; } } return -1; }
  release(s, n) { let i = 0; while (i < this.free.length && this.free[i][0] < s) i++; this.free.splice(i, 0, [s, n]); if (this.free[i + 1] && s + n === this.free[i + 1][0]) { this.free[i][1] += this.free[i + 1][1]; this.free.splice(i + 1, 1); } if (i && this.free[i - 1][0] + this.free[i - 1][1] === this.free[i][0]) { this.free[i - 1][1] += this.free[i][1]; this.free.splice(i, 1); } }

  // 把一栋完好的楼换成结构格子
  activate(k) {
    const o = this.o; if (o.st[k] === 1) return this.byB.get(k); if (o.st[k] === 2) return null; const W = o.w[k], D = o.d[k], H = o.h[k], m = o.mk[k] >= 0 ? this.masks[o.mk[k]] : null; const deck = k >= this.nReal; const u = H > 120 ? 9 : 7.4, nx = m ? m.nx : clamp(Math.round(W / u), 1, 16), nz = m ? m.nz : clamp(Math.round(D / u), 1, 16), ny = deck ? Math.max(1, Math.round(H / 7)) : clamp(Math.round(H / (H > 120 ? 8.2 : 7)), 1, 40), n = nx * ny * nz;
    let s = this.fs.length ? this.alloc(n) : -1; while (s < 0 && this.active.length) { this.retire(this.active[0]); s = this.fs.length ? this.alloc(n) : -1; } if (s < 0) { this.vanish(k, 0, 0, 0, false); return null; }
    const slot = this.fs.pop(), b = { k, slot, s, n, nx, ny, nz, sx: W / nx, sy: H / ny, sz: D / nz, alive: new Uint8Array(n), ext: new Uint8Array(n), open: new Uint8Array(n), grp: new Uint8Array(n), orig: new Uint16Array(ny), cnt: new Uint16Array(ny), left: 0, checkAt: Infinity, born: this.now, X: o.x[k], Z: o.z[k], c: o.c[k], q: o.s[k], y0: o.y[k], deck, st: Math.floor(o.sty[k]) }; this.S[slot] = b; this.byB.set(k, b); this.active.push(b); o.st[k] = 1;
    const T = this.tab.image.data, t = slot * 16; T.set([o.x[k], o.z[k], o.y[k], H, W, D, o.c[k], o.s[k], o.sty[k], o.rh[k], o.busy[k], G.time.value, b.sx, b.sy, b.sz, 0], t); this.tab.needsUpdate = true; const full = (x, z) => !m || (m.rows[z] >> x & 1);
    for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const i = x + nx * (z + nz * y), j = s + i; if (!full(x, z)) { this.aQ.setXYZW(j, 0, 0, 0, 0); continue; } b.alive[i] = 1; b.orig[y]++; b.cnt[y]++; b.left++; const f = (X, Y, Z) => X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz || !full(X, Z); const e = (f(x + 1, y, z) && 1) | (f(x - 1, y, z) && 2) | (f(x, y + 1, z) && 4) | (f(x, y - 1, z) && 8) | (f(x, y, z + 1) && 16) | (f(x, y, z - 1) && 32); b.ext[i] = b.open[i] = e; this.aP.setXYZW(j, (x + 0.5) * b.sx - W / 2, (y + 0.5) * b.sy, (z + 0.5) * b.sz - D / 2, slot); this.aQ.setXYZW(j, 0, e * 65, 0, 0); }
    this.touch(s); this.touch(s + n - 1); this.hull(k, false); return b;
  }
  drop(b) { this.byB.delete(b.k); this.S[b.slot] = null; this.fs.push(b.slot); for (let i = 0; i < b.n; i++) this.aQ.array[(b.s + i) * 4 + 1] = 0; this.touch(b.s); this.touch(b.s + b.n - 1); this.release(b.s, b.n); const i = this.active.indexOf(b); if (i >= 0) this.active.splice(i, 1); this.o.st[b.k] = 2; }
  retire(b) { for (let i = this.groups.length - 1; i >= 0; i--) if (this.groups[i].b === b) { this.fg.push(this.groups[i].id); this.groups.splice(i, 1); } this.fx.dust?.({ x: b.X, y: 4, z: b.Z }, 20, 6); this.drop(b); }
  // 小楼直接炸碎，或整栋都在爆心里的大楼直接气化
  vanish(k, vx, vy, vz, heat) { const o = this.o; if (o.st[k] !== 0) return 0; o.st[k] = 2; this.hull(k, false); const V = o.w[k] * o.d[k] * o.h[k], n = Math.max(1, Math.round(V / 420)); this.kills += n; const m = Math.min(n, 9); for (let i = 0; i < m; i++) { const a = (rand() - 0.5) * o.w[k], b = (rand() - 0.5) * o.d[k]; this.breakFx(o.x[k] + a * o.c[k] - b * o.s[k], o.y[k] + rand(0.1, 0.9) * o.h[k], o.z[k] + a * o.s[k] + b * o.c[k], vx, vy, vz, heat); } return n; }
  rebuild() {
    for (const b of this.active.slice()) this.drop(b); this.groups.length = 0; this.fg = Array.from({ length: LIMITS.groups - 1 }, (_, i) => LIMITS.groups - 1 - i); const o = this.o; for (let k = 0; k < this.n; k++) if (o.st[k]) { o.st[k] = 0; this.hull(k, true); } this.cg.instanceCount = 0;
  }

  // ---------- 查询 ----------
  cell(x, z) { const i = Math.floor((x + this.M.X) / HC), j = Math.floor((z + this.M.Z) / HC); return i < 0 || j < 0 || i >= this.gx || j >= this.gz ? -1 : j * this.gx + i; }
  // 命中的楼序号，没有则 -1；同时记录局部坐标供推出碰撞使用
  hit(x, y, z) {
    const c = this.cell(x, z); if (c < 0 || y < 0) return -1; const o = this.o;
    for (let i = this.hs[c]; i < this.hs[c + 1]; i++) { const k = this.hi[i]; if (o.st[k] === 2) continue; const y0 = o.y[k], H = o.h[k]; if (y < y0 || y > y0 + H + o.rh[k] * (k < this.nReal ? 0.5 : 0)) continue; const dx = x - o.x[k], dz = z - o.z[k], u = dx * o.c[k] + dz * o.s[k], v = -dx * o.s[k] + dz * o.c[k], W = o.w[k], D = o.d[k]; if (Math.abs(u) > W / 2 || Math.abs(v) > D / 2) continue;
      if (o.st[k] === 1) { const b = this.byB.get(k), ix = Math.min(b.nx - 1, Math.floor((u + W / 2) / b.sx)), iy = Math.min(b.ny - 1, Math.floor((y - y0) / b.sy)), iz = Math.min(b.nz - 1, Math.floor((v + D / 2) / b.sz)); if (!b.alive[ix + b.nx * (iz + b.nz * iy)]) continue; } else if (o.mk[k] >= 0) { const m = this.masks[o.mk[k]]; if (!(m.rows[Math.min(m.nz - 1, Math.floor((v / D + 0.5) * m.nz))] >> Math.min(m.nx - 1, Math.floor((u / W + 0.5) * m.nx)) & 1)) continue; }
      this.hu = u; this.hv = v; return k; } return -1;
  }
  solid(x, y, z) { return this.hit(x, y, z) >= 0; }
  // 把一点沿楼体局部坐标推到最近的墙外，返回世界坐标位移
  pushOut(k, out) { const o = this.o, b = o.st[k] === 1 ? this.byB.get(k) : null, m = o.mk[k] >= 0 ? this.masks[o.mk[k]] : null, W = o.w[k], D = o.d[k], nx = b ? b.nx : m ? m.nx : 1, nz = b ? b.nz : m ? m.nz : 1, fu = (this.hu / W + 0.5) * nx, fv = (this.hv / D + 0.5) * nz, a = (fu - Math.floor(fu)) * W / nx, c = (Math.ceil(fu) - fu) * W / nx, e = (fv - Math.floor(fv)) * D / nz, g = (Math.ceil(fv) - fv) * D / nz, q = Math.min(a, c, e, g); let u = 0, v = 0; if (q === a) u = -a; else if (q === c) u = c; else if (q === e) v = -e; else v = g; return out.set(u * o.c[k] - v * o.s[k], 0, u * o.s[k] + v * o.c[k]); }
  isSea(x, z) { return this.M.isWater(x, z); }
  floorAt(x, z, y, r = 2.6) {
    let top = 0; for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const X = x + a, Z = z + b, c = this.cell(X, Z); if (c < 0) continue; const o = this.o; for (let i = this.hs[c]; i < this.hs[c + 1]; i++) { const k = this.hi[i]; if (o.st[k] === 2 || o.y[k] > y) continue; const dx = X - o.x[k], dz = Z - o.z[k], u = dx * o.c[k] + dz * o.s[k], v = -dx * o.s[k] + dz * o.c[k]; if (Math.abs(u) > o.w[k] / 2 || Math.abs(v) > o.d[k] / 2) continue;
      if (o.st[k] === 1) { const q = this.byB.get(k), ix = Math.min(q.nx - 1, Math.floor((u + o.w[k] / 2) / q.sx)), iz = Math.min(q.nz - 1, Math.floor((v + o.d[k] / 2) / q.sz)); for (let iy = Math.min(q.ny - 1, Math.floor((y - q.y0) / q.sy)); iy >= 0; iy--) if (q.alive[ix + q.nx * (iz + q.nz * iy)]) { top = Math.max(top, q.y0 + (iy + 1) * q.sy); break; } }
      else { if (o.mk[k] >= 0) { const m = this.masks[o.mk[k]]; if (!(m.rows[Math.min(m.nz - 1, Math.floor((v / o.d[k] + 0.5) * m.nz))] >> Math.min(m.nx - 1, Math.floor((u / o.w[k] + 0.5) * m.nx)) & 1)) continue; } const t = o.y[k] + o.h[k]; if (t <= y) top = Math.max(top, t); } } } return top;
  }
  raycast(o, d, max = 3000) { for (let t = 4; t < max; t += Math.max(2.5, t * 0.0035)) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < 0) return t; if (y < 280) { if (this.hit(x, y, z) >= 0) return t; } else if (d.y > 0 && y > 640) return max; if (y < 640 && this.extra?.(x, y, z)) return t; } return max; }
  near(x, z, r, out = []) { out.length = 0; const S = ++this.stamp, i0 = clamp(Math.floor((x - r + this.M.X) / HC), 0, this.gx - 1), i1 = clamp(Math.floor((x + r + this.M.X) / HC), 0, this.gx - 1), j0 = clamp(Math.floor((z - r + this.M.Z) / HC), 0, this.gz - 1), j1 = clamp(Math.floor((z + r + this.M.Z) / HC), 0, this.gz - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * this.gx + i; for (let q = this.hs[c]; q < this.hs[c + 1]; q++) { const k = this.hi[q]; if (this.mark[k] === S || this.o.st[k] === 2) continue; this.mark[k] = S; out.push(k); } } return out; }

  // ---------- 伤害 ----------
  breakFx(x, y, z, vx, vy, vz, heat) { const B = this.budget; if (B.debris > 0) { const n = B.debris > 30 ? 3 : 1; B.debris -= n; this.fx.debris?.spawnCell(x, y, z, vx, vy, vz, n, heat); } if (B.puff > 0 && Math.random() < 0.55) { B.puff--; this.fx.cellPuff?.(x, y, z, vx, vy, vz, heat); } }
  kill(b, i, vx, vy, vz, heat) {
    const x = i % b.nx, z = ((i / b.nx) | 0) % b.nz, y = (i / (b.nx * b.nz)) | 0; b.alive[i] = 0; b.cnt[y]--; b.left--; this.kills++; const Q = this.aQ.array, j = b.s + i; Q[j * 4 + 1] = 0; this.touch(j); const P = this.aP.array, lx = P[j * 4], lz = P[j * 4 + 2]; this.breakFx(b.X + lx * b.c - lz * b.q, b.y0 + P[j * 4 + 1], b.Z + lx * b.q + lz * b.c, vx, vy, vz, heat); this.expose(b, x, y, z, heat ? 0.5 : 0.12); b.checkAt = Math.min(b.checkAt, this.now + rand(0.10, 0.45));
  }
  expose(b, x, y, z, ch) { // 露出邻格断面，并让共享的角点错动，断口就不会是整齐的方块
    const Q = this.aQ.array; for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy && !dz) continue; const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= b.nx || Y >= b.ny || Z >= b.nz) continue; const i = X + b.nx * (Z + b.nz * Y); if (!b.alive[i]) continue; const j = (b.s + i) * 4;
      let m = Q[j + 2]; for (let c = 0; c < 8; c++) if ((!dx || (c & 1 ? 1 : -1) === -dx) && (!dy || (c & 2 ? 1 : -1) === -dy) && (!dz || (c & 4 ? 1 : -1) === -dz)) m |= 1 << c; Q[j + 2] = m; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) === 1) { b.open[i] |= dx ? (dx > 0 ? 2 : 1) : dy ? (dy > 0 ? 8 : 4) : dz > 0 ? 32 : 16; Q[j + 1] = b.ext[i] + 64 * b.open[i]; Q[j + 3] = Math.min(1, Q[j + 3] + ch); } this.touch(b.s + i); }
  }
  // 通用伤害：dist(px,py,pz) 返回到伤害体表面的距离，impulse 写入碎块速度
  // 楼体（旋转的长方体）到伤害轴线的最短距离：两个凸体间交替投影，几步就收敛
  gap(k, proj) { const o = this.o, c = o.c[k], s = o.s[k], hw = o.w[k] / 2, hd = o.d[k] / 2, y0 = o.y[k], y1 = y0 + o.h[k], p = _g; let x = o.x[k], y = (y0 + y1) / 2, z = o.z[k], d = 1e9; for (let i = 0; i < 9; i++) { proj(x, y, z, p); const dx = p.x - o.x[k], dz = p.z - o.z[k], u = clamp(dx * c + dz * s, -hw, hw), v = clamp(-dx * s + dz * c, -hd, hd); x = o.x[k] + u * c - v * s; y = clamp(p.y, y0, y1); z = o.z[k] + u * s + v * c; const e = Math.hypot(x - p.x, y - p.y, z - p.z); if (d - e < 0.02) return e; d = e; } return d; }
  strike(list, reach, distF, velF, heat, proj) {
    let killed = 0; const o = this.o; for (const k of list) {
      const W = o.w[k], D = o.d[k], H = o.h[k], c = o.c[k], s = o.s[k]; const R = Math.hypot(W, D, H) / 2, d0 = distF(o.x[k], o.y[k] + H / 2, o.z[k]); if (d0 > R + 4) continue; const vol = W * D * H;
      if (o.st[k] === 0) { const hit = this.gap(k, proj) < reach; if (!hit) continue; if (vol < 900 || d0 < -R * 0.95) { const v = velF(o.x[k], o.y[k] + H / 2, o.z[k]); killed += this.vanish(k, v.x, v.y, v.z, heat); continue; } }
      const b = this.activate(k); if (!b) continue; const P = this.aP.array, Q = this.aQ.array, was = killed; let bi = -1, bd = 5.8, bx = 0, by = 0, bz = 0; for (let i = 0; i < b.n; i++) { if (!b.alive[i]) continue; const j = (b.s + i) * 4, lx = P[j], lz = P[j + 2], x = b.X + lx * b.c - lz * b.q, y = b.y0 + P[j + 1], z = b.Z + lx * b.q + lz * b.c, e0 = distF(x, y, z), e = e0 - 2.6 + (hsh(i * 7 + k) - 0.5) * reach * 0.34; if (e0 < bd) { bd = e0; bi = i; bx = x; by = y; bz = z; } if (e < 0) { const v = velF(x, y, z); this.kill(b, i, v.x, v.y, v.z, heat); killed++; } else if (e < reach * 0.6 && heat) { Q[j + 3] = Math.min(1, Q[j + 3] + 0.5 * (1 - e / (reach * 0.6))); this.touch(b.s + i); } } if (killed === was && bi >= 0) { const v = velF(bx, by, bz); this.kill(b, bi, v.x, v.y, v.z, heat); killed++; } /* 打中了就一定要有破坏 */ if (!b.left) this.drop(b); }
    if (killed) this.onScore?.(killed); return killed;
  }
  damageSphere(p, r, { force = 40, heat = true } = {}) { const L = this.near(p.x, p.z, r + 4, this._l1 ??= []).slice(), V = _v; return this.strike(L, r, (x, y, z) => Math.hypot(x - p.x, y - p.y, z - p.z) - r, (x, y, z) => { const dx = x - p.x, dy = y - p.y, dz = z - p.z, l = Math.hypot(dx, dy, dz) + 1, k = force * (0.6 + 6 / (l + 5)); return V.set(dx / l * k, dy / l * k + force * 0.3, dz / l * k); }, heat, (x, y, z, q) => q.set(p.x, p.y, p.z)); }
  damageCapsule(a, e, r, { force = 40, heat = true, hits = null } = {}) {
    const ux = e.x - a.x, uy = e.y - a.y, uz = e.z - a.z, L2 = ux * ux + uy * uy + uz * uz || 1, L = Math.sqrt(L2), S = ++this.stamp, out = [], step = HC * 0.8, n = Math.ceil(L / step), rr = r + 30; for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n), y = a.y + uy * t; if (y - r > 285) continue; const x = a.x + ux * t, z = a.z + uz * t, m = Math.ceil(r / HC); for (let p = -m; p <= m; p++) for (let q = -m; q <= m; q++) { const c = this.cell(x + p * HC, z + q * HC); if (c < 0) continue; for (let w = this.hs[c]; w < this.hs[c + 1]; w++) { const k = this.hi[w]; if (this.mark[k] === S || this.o.st[k] === 2) continue; this.mark[k] = S; if (this.o.y[k] + this.o.h[k] < Math.min(a.y, e.y) - r - 3) continue; out.push(k); } } }
    const V = _v, near = (x, y, z) => clamp(((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / L2, 0, 1); return this.strike(out, r, (x, y, z) => { const t = near(x, y, z); return Math.hypot(x - a.x - ux * t, y - a.y - uy * t, z - a.z - uz * t) - r; }, (x, y, z) => { const t = near(x, y, z), dx = x - a.x - ux * t, dy = y - a.y - uy * t, dz = z - a.z - uz * t, l = Math.hypot(dx, dy, dz) + 1, k = force / L; if (hits && hits.length < 40) hits.push(new THREE.Vector3(x, y, z)); return V.set(dx / l * force * 0.7 + ux * k * 0.7, dy / l * force * 0.7 + force * 0.25 + uy * k * 0.7, dz / l * force * 0.7 + uz * k * 0.7); }, heat, (x, y, z, q) => { const t = near(x, y, z); return q.set(a.x + ux * t, a.y + uy * t, a.z + uz * t); });
  }
  // 薄光刃：在指定高度把楼切断，上半截整体滑落
  sever(k, y, dir) { const o = this.o; if (o.st[k] === 2 || y < o.y[k] + 4 || y > o.y[k] + o.h[k] - 3 || k >= this.nReal) return false; const b = this.activate(k); if (!b) return false; const cy = clamp(Math.floor((y - b.y0) / b.sy), 0, b.ny - 1), L = b.nx * b.nz, up = []; for (let i = cy * L; i < b.n; i++) { if (!b.alive[i]) continue; if (i < (cy + 1) * L) { this.kill(b, i, dir.x * 40 + rand(-20, 20), rand(0, 26), dir.z * 40 + rand(-20, 20), true); } else up.push(i); } if (up.length) this.group(b, up, { tilt: dir, tiltA: 0.30, push: 5 }); this.onScore?.(L); return true; }

  // ---------- 倒塌 ----------
  group(b, list, o) {
    const id = this.fg.pop(); if (id === undefined) { for (const i of list) if (b.alive[i]) this.kill(b, i, 0, 0, 0, false); return null; } const P = this.aP.array, Q = this.aQ.array, L = b.nx * b.nz; let sx = 0, sz = 0, my = 1e9, My = 0, n = 0; const cells = []; for (const i of list) { if (!b.alive[i]) continue; const j = (b.s + i) * 4, y = (i / L) | 0; b.alive[i] = 0; b.cnt[y]--; Q[j] = id; this.touch(b.s + i); const lx = P[j], lz = P[j + 2], x = b.X + lx * b.c - lz * b.q, Y = b.y0 + P[j + 1], z = b.Z + lx * b.q + lz * b.c; cells.push({ i, x, y: Y, z, on: true }); this.expose(b, i % b.nx, y, ((i / b.nx) | 0) % b.nz, 0.05); sx += x; sz += z; my = Math.min(my, Y); My = Math.max(My, Y); n++; } if (!n) { this.fg.push(id); return null; }
    for (const c of cells) { const j = (b.s + c.i) * 4; b.open[c.i] |= 0; const x = c.i % b.nx, z = ((c.i / b.nx) | 0) % b.nz, y = (c.i / L) | 0; if (y === 0 || !b.alive[c.i - L]) { b.open[c.i] |= 8; Q[j + 1] = b.ext[c.i] + 64 * b.open[c.i]; } }
    const size = Math.max(b.nx * b.sx, b.nz * b.sz), g = { id, b, cells, n, n0: n, per: Math.max(2, n / ((My - my) / b.sy + 1)), t: 0, off: new THREE.Vector3(), v: new THREE.Vector3(), ang: 0, angV: 0, tiltA: o.tiltA ?? 0.1, axis: new THREE.Vector3(1, 0, 0), pivot: new THREE.Vector3(sx / n, my - b.sy / 2, sz / n), size, h: My - my, snd: 0, dustT: 0 };
    if (o.tilt) { g.axis.set(o.tilt.z, 0, -o.tilt.x).normalize(); g.pivot.x += o.tilt.x * size * 0.4; g.pivot.z += o.tilt.z * size * 0.4; if (o.push) g.v.set(o.tilt.x * o.push, 0, o.tilt.z * o.push); } else { const a = rand(TAU); g.axis.set(Math.cos(a), 0, Math.sin(a)); } b.left -= n; this.groups.push(g); if (n > 14) this.onCollapse?.(g); return g;
  }
  evaluate(b) {
    b.checkAt = Infinity; if (b.deck) return; const L = b.nx * b.nz, seen = new Uint8Array(b.n), S = this._st ??= new Int32Array(16384); let sp = 0, al = 0; for (let i = 0; i < b.n; i++) if (b.alive[i]) { al++; if (i < L) { S[sp++] = i; seen[i] = 1; } } if (!al) { if (!this.groups.some((g) => g.b === b)) this.drop(b); return; }
    while (sp) { const i = S[--sp], x = i % b.nx, z = ((i / b.nx) | 0) % b.nz, y = (i / L) | 0; const t = (c, k) => { if (c && b.alive[k] && !seen[k]) { seen[k] = 1; S[sp++] = k; } }; t(x > 0, i - 1); t(x < b.nx - 1, i + 1); t(z > 0, i - b.nx); t(z < b.nz - 1, i + b.nx); t(y > 0, i - L); t(y < b.ny - 1, i + L); }
    let weak = -1; for (let y = 0; y < b.ny - 1; y++) if (b.orig[y] && b.cnt[y] / b.orig[y] < 0.56) { weak = y; break; } const loose = [], drop = []; let ax = 0, az = 0, an = 0; for (let i = 0; i < b.n; i++) { if (!b.alive[i]) continue; const y = (i / L) | 0; if (y === weak && seen[i]) { ax += i % b.nx + 0.5; az += ((i / b.nx) | 0) % b.nz + 0.5; an++; } if (weak >= 0 && y > weak) drop.push(i); else if (!seen[i]) loose.push(i); }
    if (loose.length) this.group(b, loose, { tiltA: 0.2 }); if (drop.length) { let tilt = null, tiltA = 0.05; if (an) { const u = b.nx / 2 - ax / an, v = b.nz / 2 - az / an, l = Math.hypot(u, v); if (l > 0.25) { tilt = new THREE.Vector3((u * b.c - v * b.q) / l, 0, (u * b.q + v * b.c) / l); tiltA = Math.min(0.5, l * 0.24); } } this.group(b, drop, { tilt, tiltA }); }
  }
  updateGroup(g, dt) {
    g.t += dt; const ramp = Math.min(1, 0.2 + g.t * 1.1); g.v.y -= GRAV * ramp * dt; g.off.addScaledVector(g.v, dt); g.angV += g.tiltA * (0.16 + Math.sin(Math.min(g.ang, 1.4))) * dt; g.ang += g.angV * dt; _q.setFromAxisAngle(g.axis, g.ang); let crushed = 0; const b = g.b, Q = this.aQ.array;
    _t.copy(g.pivot).applyQuaternion(_q).negate().add(g.pivot).add(g.off); const T = this.grp.image.data, o = g.id * 8; T[o] = _q.x; T[o + 1] = _q.y; T[o + 2] = _q.z; T[o + 3] = _q.w; T[o + 4] = _t.x; T[o + 5] = _t.y; T[o + 6] = _t.z; this.grp.needsUpdate = true;
    for (const c of g.cells) { if (!c.on) continue; _v.set(c.x, c.y, c.z).applyQuaternion(_q).add(_t); let dead = _v.y < 3; if (!dead && _v.y < 275 && (c.i + this.frame) % 3 === 0) { const k = this.hit(_v.x, _v.y, _v.z); if (k >= 0 && k !== b.k) { crushed++; dead = Math.random() < 0.6; if (this.o.w[k] * this.o.d[k] * this.o.h[k] < 900) this.vanish(k, g.v.x * 0.3, 4, g.v.z * 0.3, false); else { const B = this.activate(k); if (B) { const u = this.hu, v = this.hv, i = Math.min(B.nx - 1, Math.floor((u + B.nx * B.sx / 2) / B.sx)) + B.nx * (Math.min(B.nz - 1, Math.floor((v + B.nz * B.sz / 2) / B.sz)) + B.nz * Math.min(B.ny - 1, Math.floor((_v.y - B.y0) / B.sy))); if (B.alive[i]) { this.kill(B, i, g.v.x * 0.4, 4, g.v.z * 0.4, false); this.acc = (this.acc || 0) + 1; } } } } }
      if (dead) { crushed++; c.on = false; g.n--; const j = b.s + c.i; Q[j * 4 + 1] = 0; this.touch(j); this.breakFx(_v.x, Math.max(1, _v.y), _v.z, g.v.x + rand(-16, 16), rand(4, 18), g.v.z + rand(-16, 16), false); if (!g.landed && _v.y < 8) { g.landed = true; this.fx.collapseHit?.(_v.clone(), g.size, g.n0); } } }
    if (crushed) { const k = Math.min(1, crushed / g.per); g.v.y *= 1 - 0.42 * k; g.angV *= 1 - 0.08 * k; g.snd += crushed; if (g.snd > g.per * 1.4) { g.snd = 0; this.fx.rumble?.(_v.set(g.pivot.x + g.off.x, 8, g.pivot.z + g.off.z), Math.min(1, g.n0 / 160), g.size); } }
    if (g.n < Math.min(5, g.n0 * 0.4) || g.t > 16) { for (const c of g.cells) if (c.on) { _v.set(c.x, c.y, c.z).applyQuaternion(_q).add(_t); c.on = false; Q[(b.s + c.i) * 4 + 1] = 0; this.touch(b.s + c.i); this.breakFx(_v.x, Math.max(1, _v.y), _v.z, g.v.x, g.v.y * 0.4, g.v.z, false); } T.set([0, 0, 0, 1, 0, 0, 0, 0], o); this.fg.push(g.id); b.checkAt = this.now + 0.1; return false; } return true;
  }
  update(dt) {
    this.now += dt; this.frame = (this.frame || 0) + 1; this.budget.debris = Math.min(64, this.budget.debris + 40); this.budget.puff = Math.min(26, this.budget.puff + 14); let ch = 0; for (let i = this.active.length - 1; i >= 0; i--) { const b = this.active[i]; if (b && this.now > b.checkAt && ch < 8) { ch++; this.evaluate(b); } }
    for (let i = this.groups.length - 1; i >= 0; i--) { const g = this.groups[i]; if (g && !this.updateGroup(g, dt)) { const j = this.groups.indexOf(g); if (j >= 0) this.groups.splice(j, 1); } } if (this.acc) { this.onScore?.(this.acc, true); this.acc = 0; }
    if (this.hiC >= 0) { for (const a of [this.aP, this.aQ]) { a.addUpdateRange(this.lo * 4, (this.hiC - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = 1e9; this.hiC = -1; } const f = this.free[this.free.length - 1]; this.cg.instanceCount = f && f[0] + f[1] === LIMITS.cells ? f[0] : LIMITS.cells; this.cm.visible = this.cg.instanceCount > 0;
  }
}
const FULL = [[-0.5, 0.5, -0.5, 0.5]], _v = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _g = new THREE.Vector3();
const hsh = (n) => { n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
