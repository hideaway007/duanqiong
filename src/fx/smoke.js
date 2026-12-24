// 体积烟火粒子：CPU 更新和按深度排序，半分辨率绘制，五向受光 + 黑体辐射 + 软边缘。
import * as THREE from 'three';
import { G, FOG_PARS, NL } from '../gfx/core.js';
import { LIMITS } from '../config.js';
import { GRID, FRAMES } from './volume.js';
import { rand, TAU } from '../util.js';

const VS = /* glsl */`
attribute vec4 iP, iQ, iR; uniform vec4 fxP[${NL}]; uniform vec3 fxC[${NL}]; uniform vec3 uPlayer, uSun, SUND; uniform float uDay; varying vec2 vU0, vU1, vP; varying vec4 vW; varying float vF, vA, vH, vZ, vS, vK, vPl; varying vec3 vT, vSunC, vAmb, vFxC, vWP; varying vec4 vFx; varying float vFz, vSz;
vec2 cellUv(float f, vec2 q){ return (vec2(mod(f, ${GRID}.0), floor(f/${GRID}.0)) + q)/${GRID}.0; }
void main(){ vec4 mv = viewMatrix*vec4(iP.xyz, 1.0); float c = cos(iQ.x), s = sin(iQ.x); vec2 q = position.xy; vZ = -mv.z; vS = iP.w; mv.xy += mat2(c, s, -s, c)*q*iP.w; mv.z += min(iP.w*0.35, max(0.0, -mv.z - 4.0)*0.5); vP = q; vec2 u = q*0.488 + 0.5; float f = clamp(iQ.y, 0.0, ${FRAMES - 1}.0); vF = fract(f); vU0 = cellUv(floor(f), u); vU1 = cellUv(min(floor(f) + 1.0, ${FRAMES - 1}.0), u); vA = iQ.z; vH = iQ.w; vT = iR.rgb; vK = iR.w;
  mat2 R = mat2(c, -s, s, c); vec3 sv = mat3(viewMatrix)*SUND; sv.xy = R*sv.xy; vec3 w = sv*sv; vW = vec4(sv.x > 0.0 ? w.x : 0.0, sv.x > 0.0 ? 0.0 : w.x, sv.y > 0.0 ? w.y : 0.0, sv.y > 0.0 ? 0.0 : w.y); vSz = sv.z > 0.0 ? w.z : w.z*0.25; float lowSh = smoothstep(5.0, 70.0, iP.y); vSunC = mix(uSun, vec3(2.0,1.90,1.70), uDay)*mix(mix(0.22, 0.7, uDay), 1.0, lowSh); vAmb = mix(mix(vec3(0.085,0.070,0.095), vec3(0.17,0.085,0.10), smoothstep(0.0, 160.0, iP.y)), vec3(0.24,0.29,0.36), uDay); { float wh = smoothstep(0.70, 0.84, min(iR.x, min(iR.y, iR.z)))*step(iQ.w, 0.01); vSunC = mix(vSunC, mix(vec3(1.45,1.02,0.78), vec3(1.5,1.48,1.42), uDay)*mix(0.35, 1.0, lowSh), wh*0.8); vAmb += vec3(0.075,0.115,0.175)*wh; }
  vec3 dir = vec3(0.0); vFxC = vec3(0.0); for(int i=0;i<${NL};i++){ vec3 l = fxP[i].xyz - iP.xyz; float d2 = dot(l,l), Rr = fxP[i].w*1.2; if(d2 > Rr*Rr) continue; float k = 1.0 - d2/(Rr*Rr); vec3 e = fxC[i]*k*k/(1.0 + d2*0.0016); vFxC += e; dir += normalize(l + 1e-3)*dot(e, vec3(0.33)); } vec3 fd = mat3(viewMatrix)*(dir/max(length(dir), 1e-4)); fd.xy = R*fd.xy; vec3 fw = fd*fd; vFx = vec4(fd.x > 0.0 ? fw.x : 0.0, fd.x > 0.0 ? 0.0 : fw.x, fd.y > 0.0 ? fw.y : 0.0, fd.y > 0.0 ? 0.0 : fw.y); vFz = fd.z > 0.0 ? fw.z : fw.z*0.3;
  vec3 pl = (viewMatrix*vec4(uPlayer, 1.0)).xyz; float pz = -pl.z; vec2 a = pl.xy/pz*vZ - (viewMatrix*vec4(iP.xyz,1.0)).xy; float inF = 1.0 - smoothstep(pz - 6.0, pz + 14.0, vZ); vPl = inF; vWP = iP.xyz; gl_Position = projectionMatrix*mv; }`;
const FS = /* glsl */`
precision highp float; varying vec2 vU0, vU1, vP; varying vec4 vW; varying float vF, vA, vH, vZ, vS, vK, vPl; varying vec3 vT, vSunC, vAmb, vFxC, vWP; varying vec4 vFx; varying float vFz, vSz; uniform sampler2D a0, a1, b0, b1; uniform highp sampler2D tD; uniform float near, far; uniform vec2 rs; ${FOG_PARS}
vec3 fire(float t){ vec3 c = mix(vec3(0.0), vec3(0.55,0.035,0.004), smoothstep(0.16, 0.36, t)); c = mix(c, vec3(3.4,0.55,0.05), smoothstep(0.32, 0.56, t)); c = mix(c, vec3(6.6,1.75,0.17), smoothstep(0.54, 0.80, t)); return mix(c, vec3(12.0,5.2,1.1), smoothstep(0.80, 1.06, t)); }
void main(){ vec4 A, B; if(vK < 0.5){ A = mix(texture2D(a0, vU0), texture2D(a0, vU1), vF); B = mix(texture2D(a1, vU0), texture2D(a1, vU1), vF); } else { A = mix(texture2D(b0, vU0), texture2D(b0, vU1), vF); B = mix(texture2D(b1, vU0), texture2D(b1, vU1), vF); }
  float al = A.a*vA; if(al < 0.004) discard; float d = textureLod(tD, gl_FragCoord.xy/rs, 0.0).r, z = near*far/(far - d*(far - near)); al *= clamp((z - vZ + vS*0.30)/(vS*0.42), 0.0, 1.0)*smoothstep(1.5, 9.0 + vS*0.25, vZ)*mix(1.0, 0.30, vPl*smoothstep(1.0, 0.2, length((gl_FragCoord.xy/rs - 0.5)*vec2(rs.x/rs.y, 1.0))*2.2)); if(al < 0.004) discard;
  float sl = dot(vW, vec4(A.rgb, B.r)) + vSz*B.g, fl = dot(vFx, vec4(A.rgb, B.r)) + vFz*B.g; vec3 c = vT*(vSunC*sl*1.5 + vAmb*(0.35 + 0.75*A.b + 0.35*B.g)*1.5 + vFxC*(fl*0.9 + 0.10)); float ht = B.b*vH; if(vH > 0.0) c += fire(min(ht, 1.1));
  vec3 fr = vWP - cameraPosition; float fd = length(fr); vec4 hz = haze(fr/fd, fd, cameraPosition.y); c = mix(c, hz.rgb, hz.a*0.85); gl_FragColor = vec4(c*al, al); }`;

export class Smoke {
  constructor(books) {
    const N = this.N = LIMITS.smoke, g = this.g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2)), at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.A = ['iP', 'iQ', 'iR'].map(at); g.instanceCount = 0;
    const [a, b] = books.rt, u = { a0: { value: a.textures[0] }, a1: { value: a.textures[1] }, b0: { value: b.textures[0] }, b1: { value: b.textures[1] }, tD: { value: null }, near: { value: 1 }, far: { value: 1 }, rs: { value: new THREE.Vector2() }, uHorizon: G.horizon, SUND: G.sun, uDay: G.day, fxP: G.fxP, fxC: G.fxC, uPlayer: G.player, uSun: { value: new THREE.Vector3(2.35, 0.86, 0.22) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.userData.u = u;
    this.p = Array.from({ length: N }, () => ({ on: false })); this.head = 0; this.load = 0; this.key = new Uint32Array(N); this.live = 0;
  }
  // o: 位置速度 + life 秒, s0→s1 半径, heat 热度, a 不透明度, c 反照率, k 序列(0 火球 1 尘烟), f0→f1 使用的帧区间
  add(x, y, z, vx, vy, vz, o) {
    // 名额紧张时，普通尘土按比例放弃，主爆炸（pri）的烟团不会被挤掉
    const pr = o.pri ?? this.pri ?? 0; if (!pr && this.live > 1500 && Math.random() < (this.live - 1500) / 700) return null; let i = this.head, p = this.p[i]; for (let t = 0; t < 60 && p.on && (p.pri || p.age < p.life * 0.6); t++) { i = (i + 1) % this.N; p = this.p[i]; } if (p.on && p.pri && !pr) return null; p.pri = pr; this.head = (i + 1) % this.N; p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.age = -(o.delay || 0); p.life = o.life; p.s0 = o.s0; p.s1 = o.s1; p.heat = o.heat || 0; p.a = o.a ?? 1; p.c = o.c || GREY; p.k = o.k || 0; p.f0 = o.f0 ?? 0; p.f1 = o.f1 ?? 1; p.drag = o.drag ?? 2.4; p.rise = o.rise ?? 2; p.r = rand(TAU); p.w = rand(-0.22, 0.22) * (o.spin ?? 1); p.ease = o.ease ?? 3; this.load++; return p; }
  update(dt, cam) {
    const e = cam.matrixWorldInverse.elements, K = this.key; let n = 0, area = 0; for (let i = 0; i < this.N; i++) { const p = this.p[i]; if (!p.on) continue; p.age += dt; if (p.age >= p.life) { p.on = false; continue; } if (p.age < 0) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += (p.vx + 1.6) * dt; p.y += (p.vy + p.rise) * dt; p.z += (p.vz + 0.9) * dt; p.r += p.w * dt; if (p.y < 0.5) p.y = 0.5; const z = -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]); if (z < 1) continue; const q = p.s1 / z; area += Math.min(1.2, q * q * 9); K[n++] = ((1048575 - Math.min(1048575, z * 60)) << 12 >>> 0) + i; }
    K.subarray(0, n).sort(); const [P, Q, R] = this.A.map((a) => a.array); for (let j = 0; j < n; j++) { const p = this.p[K[j] & 4095], t = p.age / p.life, g = 1 - Math.pow(1 - t, p.ease), o = j * 4; P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s0 + (p.s1 - p.s0) * g; Q[o] = p.r; Q[o + 1] = (p.f0 + (p.f1 - p.f0) * t) * (FRAMES - 1); Q[o + 2] = p.a * Math.min(1, (1 - t) * 3.2) * Math.min(1, p.age * 14 + 0.25); Q[o + 3] = p.heat; R[o] = p.c[0]; R[o + 1] = p.c[1]; R[o + 2] = p.c[2]; R[o + 3] = p.k; }
    this.area = area * 40; this.g.instanceCount = this.live = n; for (const a of this.A) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
  clear() { for (const p of this.p) p.on = false; }
}
const GREY = [0.20, 0.19, 0.18];
