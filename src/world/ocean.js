// 真实起伏的海面：顶点和片元共用同一套波形函数；另有一张跟随机体的水波模拟，负责压浪、尾迹和爆炸涟漪。
import * as THREE from 'three';
import { G, FOG_PARS, LIGHT_PARS, NL } from '../gfx/core.js';

const N = 512, SIZE = 340, NP = 10; // 模拟网格：512 格覆盖 340 米
const SEA = /* glsl */`
// 返回 (高度, 高度对 x 的导数, 高度对 z 的导数)；波峰尖、波谷平，层层叠加并互相拖曳
vec3 sea(vec2 p0, float t, int n, float px){
  const float K = 0.078; vec2 p = p0*K; float f = 1.0, a = 1.0, tm = 0.92, it = 0.0, W = 0.0, h = 0.0; vec2 g = vec2(0.0);
  for(int i=0;i<17;i++){ if(i >= n) break; float an = 2.2 + sin(it)*1.35; vec2 d = vec2(sin(an), cos(an)); float x = dot(d, p)*f + t*tm; float w = exp(sin(x) - 1.0), dx = w*cos(x); float v = a*(1.0 - smoothstep(0.35, 1.5, px*K*f)); h += (w - 0.4658)*v; g += d*dx*f*v; W += a; p -= d*dx*a*0.30; it += 1232.4; a *= 0.838; f *= 1.255; tm *= 1.10; }
  return vec3(h, g*K)/W; }`;

class Ripples {
  constructor(renderer) {
    this.r = renderer; const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(N, N, o); this.b = new THREE.WebGLRenderTarget(N, N, o); this.c = new THREE.Vector2(1e6, 1e6); this.q = [];
    const arr = () => ({ value: Array.from({ length: NP }, () => new THREE.Vector4()) }); this.u = { t: { value: null }, sh: { value: new THREE.Vector2() }, pA: arr(), pB: arr(), n: { value: 0 }, k: { value: 1 } };
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 sh; uniform vec4 pA[${NP}], pB[${NP}]; uniform int n; uniform float k;
      vec4 s(vec2 u){ u += sh; return any(lessThan(u, vec2(0.0))) || any(greaterThan(u, vec2(1.0))) ? vec4(0.0) : textureLod(t, u, 0.0); }
      void main(){ vec2 e = vec2(1.0/${N}.0, 0.0); vec4 c = s(vUv); vec4 L = s(vUv - e), R = s(vUv + e), U = s(vUv + e.yx), D = s(vUv - e.yx); float h = 2.0*c.r - c.g + 0.24*(L.r + R.r + U.r + D.r - 4.0*c.r); h *= 0.988; float foam = mix(c.b, (L.b + R.b + U.b + D.b)*0.25, 0.12)*0.9905; float hp = c.r*0.988;
        vec2 w = (vUv - 0.5)*${SIZE}.0; for(int i=0;i<${NP};i++){ if(i >= n) break; vec2 a = pA[i].xy, b = pA[i].zw, ab = b - a; float tt = clamp(dot(w - a, ab)/max(dot(ab, ab), 1e-4), 0.0, 1.0); float d = length(w - a - ab*tt)/pB[i].x; float g = exp(-d*d); h += pB[i].y*g; foam = max(foam, pB[i].z*smoothstep(1.35, 0.35, d)); }
        vec2 q = abs(vUv - 0.5)*2.0; float ed = smoothstep(1.0, 0.86, max(q.x, q.y)); gl_FragColor = vec4(clamp(h, -7.0, 7.0)*ed, clamp(hp, -7.0, 7.0)*ed, clamp(foam, 0.0, 1.0)*ed, 1.0); }` });
    this.q3 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.q3.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q3); this.cam = new THREE.Camera(); this.acc = 0;
  }
  // 沿线段推水：r 半径，s 强度（负为压下），foam 泡沫量
  poke(x0, z0, x1, z1, r, s, foam = 0) { if (this.q.length < 60) this.q.push([x0, z0, x1, z1, r, s, foam]); }
  step(cx, cz) { const st = SIZE / N, nx = Math.round(cx / st) * st, nz = Math.round(cz / st) * st, u = this.u; let dx = (nx - this.c.x) / SIZE, dz = (nz - this.c.y) / SIZE; if (Math.abs(dx) > 1 || Math.abs(dz) > 1) dx = dz = 9; u.sh.value.set(dx, dz); this.c.set(nx, nz); const L = this.q.splice(0, NP); L.forEach((p, i) => { u.pA.value[i].set(p[0] - nx, p[1] - nz, p[2] - nx, p[3] - nz); u.pB.value[i].set(p[4], p[5], p[6], 0); }); u.n.value = L.length; u.t.value = this.a.texture; this.r.setRenderTarget(this.b); this.r.render(this.s, this.cam); [this.a, this.b] = [this.b, this.a]; }
  update(dt, cx, cz) { this.acc = Math.min(0.05, this.acc + dt); let n = 0; const ac = this.r.autoClear; this.r.autoClear = false; while (this.acc >= 1 / 60 && n++ < 3) { this.acc -= 1 / 60; this.step(cx, cz); } this.r.autoClear = ac; this.r.setRenderTarget(null); }
}

export class Ocean {
  constructor(renderer, scene, M, maps) {
    this.rip = new Ripples(renderer); this.M = M; const p = [0, 0, 0], ix = [], S = 288, R = [1.6]; while (R[R.length - 1] < 34000) { const r = R[R.length - 1]; R.push(r * (r < 900 ? 1.034 : 1.085)); } for (const r of R) for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); } for (let i = 0; i < S; i++) ix.push(0, 1 + i, 1 + (i + 1) % S); for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < S; i++) { const a = 1 + k * S + i, b = 1 + k * S + (i + 1) % S, c = a + S, d = b + S; ix.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.u = { uNight: G.night, uTime: G.time, uNoise: G.noise, uHorizon: G.horizon, SUND: G.sun, uDay: G.day, uSky: G.skyA, uSkyB: G.skyB, uMap: { value: maps.t }, uFar: { value: maps.f }, uC: { value: new THREE.Vector3() }, tR: { value: null }, uRC: { value: new THREE.Vector2() }, uEng: G.eng, uEngC: G.engC, fxP: G.fxP, fxC: G.fxC, capA: G.capA, capB: G.capB, capC: G.capC };
    const MASK = /* glsl */`uniform sampler2D uMap, uFar; vec2 mask(vec2 w, float lod){ return abs(w.x) < ${M.X.toFixed(1)} && abs(w.y) < ${M.Z.toFixed(1)} ? textureLod(uMap, vec2(w.x/${(2 * M.HX).toFixed(2)} + 0.5, w.y/${(2 * M.HZ).toFixed(2)} + 0.5), lod).rg : vec2(textureLod(uFar, w/${(2 * M.FH).toFixed(1)} + 0.5, 0.0).r, 0.0); }
      // 开阔水域浪大，河道和岸边浪小
      float openness(vec2 w){ float a = mask(w, 0.0).r, b = mask(w, 4.0).r; return smoothstep(0.5, 0.95, a)*mix(0.10, 1.0, smoothstep(0.62, 1.0, b)); }`;
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: /* glsl */`precision highp float; uniform float uTime; uniform vec3 uC; uniform sampler2D tR; uniform vec2 uRC; varying vec3 vP; varying float vOp, vCr; ${MASK} ${SEA}
      void main(){ vec2 w = position.xz + uC.xz; float r = length(position.xz); vOp = openness(w); float A = 10.0*vOp*(1.0 - smoothstep(500.0, 1700.0, r)); vec3 s = A > 0.01 ? sea(w, uTime, 9, r*0.022) : vec3(0.0); vec2 q = (w - uRC)/${SIZE}.0 + 0.5; float rp = any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0))) ? 0.0 : textureLod(tR, q, 0.0).r; vCr = s.x*11.0; vP = vec3(w.x, s.x*A + rp*step(0.01, vOp), w.y); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }`,
      fragmentShader: /* glsl */`precision highp float; varying vec3 vP; varying float vOp, vCr; uniform float uTime, uNight; uniform sampler2D uNoise, uSky, uSkyB, tR; uniform vec2 uRC; uniform vec4 uEng; uniform vec3 uEngC; ${MASK} ${SEA} ${FOG_PARS} ${LIGHT_PARS}
      vec3 skyAt(vec3 d, float lod){ vec2 u = vec2(atan(d.x, d.z)*0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0))*0.31830989 + 0.5); vec3 c = vec3(0.0); if(uDay < 0.999) c += textureLod(uSky, u, lod).rgb*(1.0 - uDay); if(uDay > 0.001) c += textureLod(uSkyB, u, lod).rgb*uDay; return min(c, vec3(14.0)); }
      void main(){ vec2 w = vP.xz; float mk = mask(w, 0.0).r; if(mk < 0.5) discard; vec3 tv = cameraPosition - vP; float dist = length(tv); vec3 V = tv/dist; float px = clamp(max(length(dFdx(w)), length(dFdy(w))), 0.0, 300.0);
        vec3 s = sea(w, uTime, dist < 900.0 ? 17 : 12, px); float k = 1.0/(1.0 + dist*0.00085); vec2 g = s.yz*13.5*mix(0.22, 1.0, vOp);
        vec2 q = (w - uRC)/${SIZE}.0 + 0.5; float foam = 0.0; if(all(greaterThan(q, vec2(0.004))) && all(lessThan(q, vec2(0.996)))){ vec2 e = vec2(1.0/${N}.0, 0.0); float st = ${(SIZE / N * 2).toFixed(4)}; vec4 c = textureLod(tR, q, 0.0); g += vec2(textureLod(tR, q + e, 0.0).r - textureLod(tR, q - e, 0.0).r, textureLod(tR, q + e.yx, 0.0).r - textureLod(tR, q - e.yx, 0.0).r)/st*1.15; foam = c.b; }
        vec2 r1 = texture2D(uNoise, w*0.071 + uTime*vec2(0.031,0.022)).rg - 0.5, r2 = texture2D(uNoise, w.yx*0.19 - uTime*vec2(0.043,0.027)).gr - 0.5; { float nf = 1.0 - smoothstep(0.05, 0.50, px); if(nf > 0.01){ vec2 r3 = texture2D(uNoise, w*0.43 + uTime*vec2(0.09,-0.06)).rg - 0.5, r4 = texture2D(uNoise, w.yx*0.97 - uTime*vec2(0.12,0.10)).gr - 0.5; g += (r3*0.20 + r4*0.13)*nf; } } g += (r1*0.085 + r2*0.060)*(1.0 - smoothstep(0.4, 3.0, px)); g *= mix(0.42, 1.0, k); vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        if(cameraPosition.y < -0.8){ vec3 n = -normalize(vec3(-g.x*0.75, 1.0, -g.y*0.75)); vec3 I = -V, T = refract(I, n, 1.333); float tir = dot(T, T) < 0.01 ? 1.0 : smoothstep(0.62, 0.42, dot(I, -n)); vec3 win = dot(T, T) < 0.01 ? vec3(0.0) : skyAt(normalize(T), 2.0)*0.62 + mix(vec3(16.0,9.0,3.6), vec3(13.0,14.0,13.0), uDay)*pow(max(dot(normalize(T), SUND), 0.0), 60.0); vec3 deepc = vec3(0.006,0.085,0.150)*(0.7 + 1.6*smoothstep(0.0, 0.5, length(g))); vec3 u = mix(win*vec3(0.62,0.95,0.90), deepc, tir) + vec3(0.02,0.20,0.20)*pow(clamp(length(g)*1.4, 0.0, 1.0), 2.0); u = mix(u, vec3(0.45,0.72,0.78), foam*0.35); gl_FragColor = vec4(u, 1.0); return; }
        float nv = dot(N, V); if(nv < 0.03){ N = normalize(N + V*(0.03 - nv)*1.2); nv = 0.03; }
        float F = 0.022 + 0.978*pow(1.0 - nv, 5.0); F *= mix(0.80, 0.46, 1.0 - k); vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.06 + 0.16*(1.0 - k); vec3 refl = skyAt(normalize(R), 1.2 + 2.6*(1.0 - k));
        // 水体：深处墨蓝，浪尖薄处透出青绿，逆光更明显
        float back = pow(max(dot(-V, normalize(vec3(SUND.x, 0.02, SUND.z))), 0.0), 2.0); float cr = smoothstep(-0.6, 2.4, vCr*vOp + length(g)*1.3); vec3 deep = mix(vec3(0.0030,0.034,0.078), vec3(0.006,0.075,0.165), uDay), teal = mix(vec3(0.010,0.170,0.190), vec3(0.020,0.255,0.300), uDay); vec3 body = mix(deep, teal, cr*(0.42 + 0.75*back)*(0.35 + 0.65*k)); body += vec3(0.05,0.22,0.12)*pow(cr, 3.0)*back*0.7; vec3 c = mix(body, refl, F);
        // 太阳碎光
        float sd = dot(normalize(R), SUND); float gl = smoothstep(0.9950, 0.99985, sd); c += mix(vec3(46.0,20.0,4.6), vec3(34.0,33.0,30.0), uDay)*gl*gl*(0.35 + 0.65*F)*(1.0 - uNight) + mix(vec3(3.0,1.05,0.20), vec3(1.2,1.2,1.15), uDay)*pow(max(sd, 0.0), 90.0)*(0.25 + F)*(1.0 - uNight*0.85);
        // 机体引擎和爆炸在水面拉出的光柱
        for(int i=0;i<${NL};i++){ vec3 l = fxP[i].xyz - vP; float d2 = dot(l,l), Rr = fxP[i].w*2.6; if(d2 > Rr*Rr) continue; float ds = max(dot(R, l)*inversesqrt(d2 + 1.0), 0.0); c += fxC[i]*(pow(ds, 160.0)*1.3 + pow(ds, 18.0)*0.035)*(1.0 - d2/(Rr*Rr)); } { vec3 l = uEng.xyz - vP; float d2 = dot(l,l); float ds = max(dot(R, l)*inversesqrt(d2 + 1.0), 0.0); c += uEngC*uEng.w*(pow(ds, 80.0)*0.9 + pow(ds, 14.0)*0.22)/(1.0 + d2*0.0004); } c += fxLight(vP, N)*vec3(0.05,0.10,0.11);
        // 泡沫：尾迹、破碎浪尖、岸线
        float n1 = texture2D(uNoise, w*0.055 + r1*0.05).b, n2 = texture2D(uNoise, w*0.17 - uTime*0.012).b, n3 = texture2D(uNoise, w*0.021).r; float f1 = texture2D(uNoise, w*0.083 + r2*0.09).g, f2 = texture2D(uNoise, w*0.31 + uTime*0.01).r; float web = (1.0 - smoothstep(0.0, 0.50, n1*0.60 + n2*0.40))*0.45 + f1*0.35 + f2*0.30; float shore = smoothstep(0.80, 0.52, mk + (n3 - 0.5)*0.35 + 0.05*sin(uTime*0.9 + n3*9.0)); float cap = smoothstep(2.3, 4.2, vCr*vOp + n3*0.7)*0.62; float fo = max(max(foam*1.25, cap), shore*0.65); float fm = smoothstep(1.06 - fo*0.98, 1.42 - fo*0.80, web*0.86 + n3*0.26 + fo*0.16)*step(0.02, fo); fm *= 1.0 - smoothstep(2.0, 12.0, px)*0.7; float sl = max(dot(N, SUND), 0.0); vec3 fc = mix(vec3(0.20,0.25,0.33), vec3(0.42,0.50,0.58), uDay) + mix(vec3(2.05,1.12,0.60), vec3(0.95,0.93,0.88), uDay)*(0.15 + sl*1.5) + fxLight(vP, N)*0.6; c = mix(c, fc*0.62, fm*0.92);
        vec4 hz = haze(-V, dist, cameraPosition.y); gl_FragColor = vec4(mix(c, hz.rgb*mix(mix(vec3(0.42,0.62,1.35), vec3(0.62,0.82,1.05), uDay), vec3(1.0), smoothstep(1200.0, 6000.0, dist)), hz.a*mix(0.55, 1.0, smoothstep(1800.0, 9000.0, dist))), 1.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; m.side = THREE.DoubleSide; this.mesh.renderOrder = -1; scene.add(this.mesh);
  }
  poke(...a) { this.rip.poke(...a); }
  update(dt, cam, P) { this.u.uC.value.set(cam.x, 0, cam.z); this.rip.update(dt, P.x, P.z); this.u.tR.value = this.rip.a.texture; this.u.uRC.value.copy(this.rip.c); }
}
