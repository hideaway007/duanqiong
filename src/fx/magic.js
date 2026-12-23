// 专属招式用到的特效模型：飞羽、棱镜、火龙卷、火鸟、小太阳、引力井、地面标记。
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { ADD, OCC, U } from './light.js';
import { pbr } from '../gfx/core.js';
import { TAU } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), vec = (c) => ({ value: new THREE.Vector3(...c) });
// 一批相同的小物件，每帧重新填写位置
export class Swarm {
  constructor(scene, geo, mat, cap, shadow = false) { this.m = new THREE.InstancedMesh(geo, mat, cap); this.m.frustumCulled = false; this.m.castShadow = shadow; this.m.count = 0; this.m.visible = false; this.cap = cap; this.n = 0; scene.add(this.m); }
  begin() { this.n = 0; } put(p, q, s = 1) { if (this.n < this.cap) this.m.setMatrixAt(this.n++, _m.compose(p, q, typeof s === 'number' ? _s.setScalar(s) : s)); } mat(m) { if (this.n < this.cap) this.m.setMatrixAt(this.n++, m); }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.m.instanceMatrix.needsUpdate = true; }
}
// 飞羽：黑漆薄刃，边缘烧红，刃尖朝 +Z
export const featherGeo = () => new ConvexGeometry([V(0, 0, 2.3), V(0.40, 0, 0.5), V(-0.40, 0, 0.5), V(0.15, 0, -1.7), V(-0.15, 0, -1.7), V(0, 0.09, 0.2), V(0, -0.09, 0.2)]);
export const featherMat = () => pbr({ key: 'feather', color: 0x3a3436, rough: 0.16, metal: 0.95, vertPars: 'varying vec3 vFp;', vertMain: 'vFp = position;', fragPars: 'varying vec3 vFp;', fragEnd: '{ float z = vFp.z, w = z > 0.5 ? mix(0.40, 0.0, (z - 0.5)/1.8) : mix(0.15, 0.40, (z + 1.7)/2.2), e = abs(vFp.x)/max(w, 0.02); outgoingLight += vec3(5.0,0.75,0.07)*smoothstep(0.62, 1.0, e) + vec3(0.10,0.010,0.002); }' });
// 浮游棱镜：长轴朝 +Z 的双锥晶体
export const prismGeo = () => new ConvexGeometry([...Array.from({ length: 6 }, (_, i) => V(Math.cos(i / 6 * TAU) * 0.62, Math.sin(i / 6 * TAU) * 0.62, -0.35)), ...Array.from({ length: 6 }, (_, i) => V(Math.cos(i / 6 * TAU) * 0.62, Math.sin(i / 6 * TAU) * 0.62, 0.55)), V(0, 0, 2.7), V(0, 0, -1.7)]);
export const prismMat = () => pbr({ key: 'prism', color: 0x7a63c8, rough: 0.06, metal: 0.85, flat: true, vertPars: 'varying vec3 vFp;', vertMain: 'vFp = position;', fragPars: 'varying vec3 vFp;', fragEnd: '{ float fr = 1.0 - abs(dot(normal, normalize(vViewPosition))); float h = 0.5 + 0.5*sin(vFp.z*2.6 + uTime*2.2 + fr*4.0); outgoingLight += mix(vec3(0.42,0.20,1.7), vec3(2.1,0.55,1.35), h)*(0.22 + fr*fr*1.9) + vec3(1.6,1.2,2.4)*exp(-dot(vFp.xy, vFp.xy)*26.0)*0.4; }' });

// 火龙卷：上宽下窄的旋转火幕，内外两层转速不同
export class Tornado {
  constructor(scene) {
    this.g = new THREE.Group(); this.u = { ...U(), k: { value: 0 }, H: { value: 170 }, R: { value: 46 }, seed: { value: Math.random() * 9 } }; const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 30, true).translate(0, 0.5, 0);
    for (const [w, sp, lay] of [[1, 1.9, 1], [0.62, 3.1, 1.5]]) { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...this.u, w: { value: w }, sp: { value: sp }, lay: { value: lay } }, vertexShader: 'uniform float H, R, w, uTime, seed; varying vec2 vU; varying vec3 vN, vE; void main(){ vU = uv; float y = position.y, r = R*w*(0.13 + 0.87*pow(y, 1.35)); vec3 p = vec3(position.x*r, y*H, position.z*r); p.x += sin(y*5.0 - uTime*2.6 + seed)*7.0*y; p.z += cos(y*4.1 - uTime*2.1 + seed)*7.0*y; vec4 mv = modelViewMatrix*vec4(p, 1.0); vN = normalize(normalMatrix*vec3(position.x, 0.0, position.z)); vE = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }', fragmentShader: `varying vec2 vU; varying vec3 vN, vE; uniform float uTime, k, sp, lay, seed; uniform sampler2D uNoise; ${OCC} void main(){ float y = vU.y, tw = y*1.7 - uTime*sp*0.42; float n = texture2D(uNoise, vec2(vU.x*2.0 + tw, y*0.8 - uTime*0.50 + seed)).r, n2 = texture2D(uNoise, vec2(vU.x*5.0 + tw*2.0, y*2.2 - uTime*0.85)).g; float st = smoothstep(0.40, 0.80, n*0.62 + n2*0.38 + (1.0 - y)*0.10); float f = abs(dot(normalize(vN), normalize(vE))); float a = st*smoothstep(0.0, 0.03, y)*smoothstep(1.0, 0.45, y)*mix(1.25, 0.5, f); vec3 c = mix(vec3(5.6,2.3,0.5), vec3(3.4,0.50,0.05), smoothstep(0.0, 0.42, y)); c = mix(c, vec3(0.75,0.06,0.02), smoothstep(0.42, 0.95, y)); gl_FragColor = vec4(c*a*k*lay*occ(0.4), 1.0); }` })); m.frustumCulled = false; m.renderOrder = 6; this.g.add(m); }
    this.g.visible = false; scene.add(this.g);
  }
  set(p, H, R, k) { this.g.visible = k > 0.003; this.g.position.set(p.x, 0, p.z); this.u.H.value = H; this.u.R.value = R; this.u.k.value = k; } hide() { this.g.visible = false; }
}

// 火鸟：两翼各九根长羽、五根尾羽和一条火焰躯干；翼展归一化为 2，朝向 +Z
export class Bird {
  constructor(scene) {
    const p = [], uv = [], kd = [], ix = [], strip = (o, dx, dz, L, w, kind) => { const N = 12, b = p.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, k = w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)), 0.7); for (const s of [-1, 1]) { p.push(o[0] + dx * L * t - dz * k * s, o[1], o[2] + dz * L * t + dx * k * s); uv.push(s, t); kd.push(kind); } if (i < N) { const a = b + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } };
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const f = i / 8, a = (68 + f * 86) / 180 * Math.PI, L = 0.98 * (1 - 0.44 * f); strip([s * 0.05, 0.012 * (i % 2), 0.10 - f * 0.12], Math.sin(a) * s, Math.cos(a), L, 0.072, 0); strip([s * 0.05, 0.03, 0.12 - f * 0.12], Math.sin(a) * s, Math.cos(a), L * 0.55, 0.05, 0); }
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.17; strip([0, 0, -0.14], Math.sin(a), -Math.cos(a), 1.15 - Math.abs(i - 2) * 0.16, 0.034, 1); } const prof = [[0.50, 0], [0.44, 0.016], [0.36, 0.044], [0.27, 0.030], [0.16, 0.052], [0.02, 0.084], [-0.14, 0.062], [-0.30, 0]], n0 = p.length / 3, M = 14; prof.forEach(([z, r], i) => { for (let j = 0; j <= M; j++) { const a = j / M * TAU; p.push(Math.cos(a) * r, Math.sin(a) * r, z); uv.push(Math.cos(a), i / 7); kd.push(2); if (i < prof.length - 1 && j < M) { const q = n0 + i * (M + 1) + j; ix.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(kd, 1)); g.setIndex(ix); this.u = { ...U(), k: { value: 0 }, flap: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: 'attribute float aK; uniform float uTime, flap; varying vec2 vU; varying float vK, vX; void main(){ vU = uv; vK = aK; vec3 p = position; float ax = abs(p.x); vX = ax; if(aK < 0.5){ p.y += (flap + 0.30)*(ax*0.72 + ax*ax*0.36); p.x *= 1.0 - abs(flap)*ax*0.34; p.z -= ax*ax*0.16; } else if(aK < 1.5){ float t = uv.y; p.y += sin(uTime*7.0 - t*5.0)*0.09*t; p.x += sin(uTime*5.0 - t*4.0 + position.x*8.0)*0.05*t; } gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.0); }', fragmentShader: `varying vec2 vU; varying float vK, vX; uniform float uTime, k; uniform sampler2D uNoise; ${OCC} void main(){ float e = 1.0 - abs(vU.x), t = vU.y; vec3 c; float a; if(vK > 1.5){ a = (0.30 + 0.55*e)*smoothstep(0.0, 0.25, t); c = mix(vec3(3.4,2.1,0.85), vec3(2.4,0.62,0.07), smoothstep(0.35, 1.0, t)); } else { float n = texture2D(uNoise, vec2(vU.x*0.22 + vX*1.7, t*0.8 - uTime*1.5)).r, n2 = texture2D(uNoise, vec2(vU.x*0.5 + vX*3.1, t*1.9 - uTime*2.4)).g; float er = smoothstep(t*0.80 - 0.10, t*0.80 + 0.28, n*0.62 + n2*0.38 + e*0.22); a = (smoothstep(0.0, 0.55, e)*er*(1.0 - t*0.45)*1.25 + exp(-vU.x*vU.x*46.0)*(1.0 - t)*0.9)*(0.16 + 0.84*smoothstep(0.02, 0.24, t)); c = mix(vec3(2.6,1.35,0.34), vec3(2.0,0.34,0.03), smoothstep(0.05, 0.50, t)); c = mix(c, vec3(1.25,0.07,0.015), smoothstep(0.50, 1.0, t)); } gl_FragColor = vec4(c*a*k*occ(0.35), 1.0); }` })); this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; scene.add(this.m);
  }
  hide() { this.m.visible = false; }
}

// 小太阳：翻滚的火球表面，边缘更红，遮住后面的东西
export class Sun {
  constructor(scene) { this.u = { ...U(), k: { value: 0 } }; this.m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: 'varying vec3 vP, vN, vE; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position, 1.0); vN = normalize(normalMatrix*normal); vE = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }', fragmentShader: `varying vec3 vP, vN, vE; uniform float uTime, k; uniform sampler2D uNoise; void main(){ float f = max(dot(normalize(vN), normalize(vE)), 0.0); vec3 q = abs(vP); q /= q.x + q.y + q.z; vec2 d = vec2(uTime*0.05, -uTime*0.035); float n = texture2D(uNoise, vP.yz*0.42 + d).r*q.x + texture2D(uNoise, vP.xz*0.42 - d).r*q.y + texture2D(uNoise, vP.xy*0.42 + d.yx).r*q.z, n2 = texture2D(uNoise, vP.yz*1.1 - d*2.0).g*q.x + texture2D(uNoise, vP.xz*1.1 + d*2.0).g*q.y + texture2D(uNoise, vP.xy*1.1 - d.yx*2.0).g*q.z; float v = n*0.6 + n2*0.4; vec3 c = mix(vec3(2.2,0.20,0.02), vec3(8.5,2.2,0.25), smoothstep(0.30, 0.55, v)); c = mix(c, vec3(15.0,9.5,3.8), smoothstep(0.52, 0.80, v + f*0.12)); c = mix(vec3(6.5,0.9,0.08), c, smoothstep(0.0, 0.5, f)); float a = smoothstep(0.0, 0.12, f); gl_FragColor = vec4(c*k*a, 0.96*a*min(1.0, k*1.5)); }` })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m); }
  set(p, r, k) { this.m.visible = k > 0.003; this.m.position.copy(p); this.m.scale.setScalar(Math.max(0.01, r)); this.u.k.value = k; } hide() { this.m.visible = false; }
}

// 引力井：全黑的球，外圈一道亮环，加一张倾斜的吸积盘
export class Well {
  constructor(scene) {
    this.g = new THREE.Group(); this.u = { ...U(), k: { value: 0 } }; const vs = 'varying vec3 vN, vE; varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; vec4 mv = modelViewMatrix*vec4(position, 1.0); vN = normalize(normalMatrix*normal); vE = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }';
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: vs, fragmentShader: 'varying vec3 vN, vE; uniform float k; void main(){ float f = max(dot(normalize(vN), normalize(vE)), 0.0), rim = pow(1.0 - f, 5.0); gl_FragColor = vec4(vec3(7.0,3.2,10.0)*rim*k*smoothstep(0.0, 0.10, f)*2.0, min(1.0, k*3.0)*smoothstep(0.0, 0.05, f)); }' }));
    const d = new THREE.Mesh(new THREE.RingGeometry(1.15, 5.2, 96, 10).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: vs, fragmentShader: `varying vec3 vP; uniform float uTime, k; uniform sampler2D uNoise; ${OCC} void main(){ float r = length(vP.xz), a = atan(vP.z, vP.x)*0.15915494, t = (r - 1.15)/4.05; float sw = a + 0.9/(r*0.55) + uTime*(0.75/(0.5 + t)); float n = texture2D(uNoise, vec2(sw*2.0, t*1.3 - uTime*0.12)).r, n2 = texture2D(uNoise, vec2(sw*6.0, t*3.4 - uTime*0.3)).g; float v = smoothstep(0.34, 0.82, n*0.6 + n2*0.4)*pow(1.0 - t, 1.5)*smoothstep(0.0, 0.05, t); vec3 c = mix(vec3(9.0,6.4,10.0), vec3(4.8,0.8,6.2), smoothstep(0.0, 0.35, t)); c = mix(c, vec3(0.7,0.25,2.6), smoothstep(0.3, 0.9, t)); gl_FragColor = vec4(c*v*k*1.5*occ(0.4), 1.0); }` })); d.rotation.set(0.32, 0, 0.2);
    for (const m of [b, d]) { m.frustumCulled = false; this.g.add(m); } b.renderOrder = 7; d.renderOrder = 8; this.g.visible = false; scene.add(this.g);
  }
  set(p, r, k) { this.g.visible = k > 0.003; this.g.position.copy(p); this.g.scale.setScalar(Math.max(0.01, r)); this.u.k.value = k; } hide() { this.g.visible = false; }
}

// 地面标记：旋转刻度的光圈。被楼挡住的部分画得很淡，看得清落点又不会像浮在空中
export class Marker {
  constructor(scene, col) {
    this.u = { ...U(), k: { value: 0 }, col: vec(col), f: { value: 0 } }; this.g = new THREE.Group(); const geo = new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2);
    for (const dim of [1, 0.22]) { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...ADD, depthTest: dim === 1, uniforms: { ...this.u, dim: { value: dim === 1 ? 1 : dim } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }', fragmentShader: 'varying vec2 vP; uniform float uTime, k, f, dim; uniform vec3 col; void main(){ float r = length(vP), a = atan(vP.y, vP.x), px = fwidth(r)*1.2; float ring = smoothstep(0.018 + px, 0.0, abs(r - 1.0)) + 0.6*smoothstep(0.008 + px, 0.0, abs(r - 0.84)); float tick = smoothstep(0.02 + px, 0.0, abs(r - 0.92) - 0.045)*step(0.86, fract(a*5.7295779 + uTime*0.35)); float arc = smoothstep(0.03 + px, 0.0, abs(r - 1.09))*step(fract(a*0.15915494 + 0.5), f); float fill = smoothstep(1.0, 0.98, r)*(0.05 + 0.10*pow(r, 4.0)); gl_FragColor = vec4(col*(ring + tick*0.8 + arc*1.1 + fill)*k*dim, 1.0); }' })); m.frustumCulled = false; m.renderOrder = 9; this.g.add(m); }
    this.g.visible = false; scene.add(this.g);
  }
  set(p, r, k, f = 0) { this.g.visible = k > 0.003; this.g.position.set(p.x, 3, p.z); this.g.scale.setScalar(r); this.u.k.value = k; this.u.f.value = f; } hide() { this.g.visible = false; }
}
