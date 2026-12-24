// 巨兽模型：网格由后台线程现算（src/gen/beast.js），这里绑骨骼；皮肤的鳞甲、湿润感和发光裂缝都在着色器里算。
import * as THREE from 'three';
import { models } from '../gen/pool.js';
import { BEASTS } from '../gen/beast.js';
import { pbr } from '../gfx/core.js';

let D = null;
export async function loadBeasts() {
  const L = await Promise.all(BEASTS.map((id) => models()[id])); D = {}; const B = (a, k, z) => new THREE.BufferAttribute(a, k, z);
  for (const { head: h, parts: p } of L) { const g = new THREE.BufferGeometry(); g.setAttribute('position', B(p.p, 3)); g.setAttribute('normal', B(p.nor, 3, true)); g.setAttribute('skinIndex', B(p.si, 4)); g.setAttribute('skinWeight', B(p.sw, 4, true)); g.setAttribute('aA', B(p.A, 4, true)); g.setAttribute('aE', B(p.E, 4, true)); g.setIndex(B(p.ix, 1)); D[h.id] = { ...h, g }; }
  return D;
}
export const beastData = (id) => D[id];

// tone：背部色、腹部色、骨质色、甲壳色；glow：发光色
export const beastMat = (u, T, key) => pbr({
  key: 'beast' + (key || ''), rough: 0.5, metal: 0, uniforms: { ...u, uBack: { value: new THREE.Color(...T.back) }, uBelly: { value: new THREE.Color(...T.belly) }, uBone: { value: new THREE.Color(...T.bone) }, uShell: { value: new THREE.Color(...T.shell) } },
  vertPars: 'attribute vec4 aA, aE; varying vec4 vA; varying vec2 vE; varying vec3 vBp, vBn;', vertMain: 'vA = aA; vE = aE.xy; vBp = position; vBn = normal;',
  fragPars: 'varying vec4 vA; varying vec2 vE; varying vec3 vBp, vBn; uniform vec3 uGlowC, uBack, uBelly, uBone, uShell; uniform float uPulse, uHurt, uRage, uDis; uniform vec3 uCoreP; uniform vec4 uEye[10], uHit[4]; uniform float uHitR, uWound;',
  fragColor: /* glsl */`{
    vec3 p = vBp, an = pow(abs(normalize(vBn)), vec3(5.0)); an /= an.x + an.y + an.z;
    vec3 pw = p + (texture2D(uNoise, p.xy*0.019 + p.z*0.013).rgb + texture2D(uNoise, p.zy*0.023 + 0.4).grb - 1.0)*7.0;
    vec4 n0 = texture2D(uNoise, p.zy*0.0075)*an.x + texture2D(uNoise, p.xz*0.0075)*an.y + texture2D(uNoise, p.xy*0.0075)*an.z;
    vec4 n1 = texture2D(uNoise, p.zy*0.031)*an.x + texture2D(uNoise, p.xz*0.031)*an.y + texture2D(uNoise, p.xy*0.031)*an.z;
    vec4 nc = texture2D(uNoise, pw.zy*0.027)*an.x + texture2D(uNoise, pw.xz*0.027)*an.y + texture2D(uNoise, pw.xy*0.027)*an.z;
    vec4 n2 = texture2D(uNoise, p.zy*0.135)*an.x + texture2D(uNoise, p.xz*0.135)*an.y + texture2D(uNoise, p.xy*0.135)*an.z;
    if(uDis > 0.001){ float dv = n1.r*0.65 + n2.r*0.35; if(dv < uDis*1.15 - 0.08) discard; mE += uGlowC*2.4*(1.0 - smoothstep(0.0, 0.07, dv - uDis*1.15 + 0.08)); }
    float ao = vA.x, bone = smoothstep(0.35, 0.65, vA.y), shell = smoothstep(0.35, 0.65, vA.z), mem = smoothstep(0.35, 0.65, vA.w), soft = 1.0 - max(bone, max(shell, mem)), g = vE.x;
    float pl = smoothstep(0.03, 0.30, n1.b), fi = smoothstep(0.02, 0.42, n2.b);
    // 腹侧颜色浅、褶皱软；背侧深、鳞片硬
    float bel = smoothstep(0.15, 0.85, n0.r*0.35 + 0.5*max(vBn.z, 0.0) + 0.35*max(-vBn.y, 0.0))*soft; vec3 c = mix(uBack, uBelly, bel*0.85); c *= 0.62 + 0.75*n0.g; c = mix(c, c*vec3(0.55,0.62,0.70), (1.0 - pl)*0.8); c *= 0.80 + 0.34*fi;
    vec3 sh = uShell*(0.55 + 0.9*n1.r)*(0.75 + 0.35*fi); sh = mix(sh, sh*vec3(0.7,0.95,0.92) + vec3(0.010,0.020,0.016), smoothstep(0.5, 0.8, n0.r)); c = mix(c, sh, shell);
    float str = 0.5 + 0.5*sin((p.y*0.8 + p.z*0.5 + p.x*0.6)*1.7 + n1.g*7.0); c = mix(c, uBone*(0.50 + 0.42*n2.r + 0.22*str)*(0.6 + 0.55*n1.r), bone); c = mix(c, uBack*0.8 + uBelly*0.25, mem);
    diffuseColor.rgb = c*mix(0.22, 1.0, ao);
    mAO = mix(0.25, 1.0, ao); mR = mix(0.46, 0.30, n0.g) + 0.22*(1.0 - pl)*soft; mR = mix(mR, 0.34 + 0.25*n1.r, shell); mR = mix(mR, 0.42, bone); mM = 0.0;
    // 裂缝：沿鳞片边界发光，越靠近脉络越密
    float beat = 0.60 + 0.40*sin(uTime*2.1 - distance(p, uCoreP)*0.085), gn = g*(0.55 + 0.9*nc.r); float w = 0.025 + 0.13*gn*gn; float cr = (1.0 - smoothstep(w*0.25, w, nc.b))*smoothstep(0.14, 0.50, gn) + (1.0 - smoothstep(0.01, 0.07, n2.b))*smoothstep(0.55, 1.0, gn)*0.35; float E = (cr*1.5 + gn*gn*0.26)*beat*(1.0 - bone*0.85); E += mem*(0.06 + 0.26*(1.0 - smoothstep(0.02, 0.22, nc.b)) + 0.12*n0.r)*(0.30 + 1.5*uRage)*beat; E += cr*uRage*0.7 + uRage*soft*(1.0 - smoothstep(0.0, 0.045, nc.b))*smoothstep(0.35, 0.65, n0.g)*0.6;
    float ey = 0.0; for(int i=0;i<10;i++){ vec3 q = p - uEye[i].xyz; q.y *= 1.5; float r = uEye[i].w; if(r > 0.0) ey = max(ey, 1.0 - smoothstep(r*0.75, r*1.05, length(q))); } diffuseColor.rgb *= 1.0 - ey;
    mE += uGlowC*(E*uPulse + ey*1.15) + vec3(1.0,0.55,0.35)*uHurt*(0.10 + 0.5*pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0));
    // 破甲后留下的熔裂伤口，和刚被打中的灼热点
    { float wd = smoothstep(1.02 - uWound*0.62, 1.10 - uWound*0.62, n0.r*0.75 + n0.g*0.45)*step(0.01, uWound); mE += vec3(3.6,0.95,0.16)*((1.0 - smoothstep(0.0, 0.075, nc.b))*1.1 + 0.10)*wd*(0.75 + 0.25*sin(uTime*5.0 + p.y*0.2)); diffuseColor.rgb *= 1.0 - 0.45*wd;
      for(int i=0;i<4;i++){ float w = uHit[i].w; if(w < 0.02) continue; float d = distance(vWP, uHit[i].xyz)/uHitR; float q = exp(-d*d*1.4)*w; mE += mix(vec3(4.4,1.15,0.18), vec3(9.0,6.2,3.4), q*q)*q*(0.22 + 1.5*(1.0 - smoothstep(0.0, 0.16, nc.b)) + 0.5*(1.0 - fi)); } }
    { float px = length(fwidth(p)); float fd = 1.0 - smoothstep(0.25, 1.6, px); float H = (pl*0.62*(soft + shell*0.55) + fi*0.13*(1.0 - mem) + n2.r*0.06 + bone*str*0.12)*1.25; vec3 q = -vViewPosition, dx = dFdx(q), dy = dFdy(q), N = normalize(vNormal), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 gr = sign(det)*(dFdx(H)*r1 + dFdy(H)*r2); mN = -gr/max(abs(det), 1e-6)*fd*uScale; float ml = length(mN); mN *= min(1.0, 0.9/max(ml, 1e-4)); }
  }`.replace('uScale', '(1.0/max(length(dFdx(-vViewPosition))/max(length(dFdx(p)), 1e-5), 1e-3))*1.7'),
});

export function makeBeast(id, tone) {
  const d = D[id], bones = d.joints.map(([n]) => { const b = new THREE.Bone(); b.name = n; b.rotation.order = 'YXZ'; return b; }), ix = Object.fromEntries(d.joints.map((j, i) => [j[0], i])); d.joints.forEach(([, p, a], i) => { if (p) { const q = d.joints[ix[p]][2]; bones[ix[p]].add(bones[i]); bones[i].position.set(a[0] - q[0], a[1] - q[1], a[2] - q[2]); } else bones[i].position.set(...a); bones[i].userData.rest = bones[i].position.clone(); });
  const sk = new THREE.Skeleton(bones, d.joints.map(([, , a]) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]))), u = { uGlowC: { value: new THREE.Vector3(...tone.glow) }, uPulse: { value: 1 }, uHurt: { value: 0 }, uRage: { value: 0 }, uDis: { value: 0 }, uWound: { value: 0 }, uHitR: { value: 13 }, uHit: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uCoreP: { value: new THREE.Vector3(...d.core) }, uEye: { value: Array.from({ length: 10 }, (_, i) => new THREE.Vector4(...(d.eyes[i] || [0, 0, 0, 0]))) } };
  const m = new THREE.SkinnedMesh(d.g, beastMat(u, tone)); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; const root = new THREE.Group(); root.add(bones[0]); return { id, data: d, mesh: m, root, bones: Object.fromEntries(d.joints.map(([n], i) => [n, bones[i]])), rest: Object.fromEntries(d.joints.map(([n, , a]) => [n, a])), u };
}
const DARK = { back: [0.030, 0.038, 0.046], belly: [0.115, 0.105, 0.092], bone: [0.44, 0.39, 0.30], shell: [0.045, 0.047, 0.050] };
export const TONES = {
  horn: { ...DARK, back: [0.046, 0.040, 0.038], shell: [0.066, 0.052, 0.044], belly: [0.14, 0.115, 0.092], glow: [1.2, 6.2, 3.3] },
  saw: { ...DARK, back: [0.030, 0.043, 0.040], shell: [0.040, 0.052, 0.046], bone: [0.50, 0.46, 0.36], glow: [0.8, 6.0, 4.4] },
  crown: { ...DARK, back: [0.040, 0.036, 0.052], shell: [0.055, 0.045, 0.064], belly: [0.13, 0.105, 0.115], glow: [0.6, 5.0, 5.8] },
  abyss: { ...DARK, back: [0.022, 0.029, 0.038], shell: [0.034, 0.040, 0.046], belly: [0.10, 0.096, 0.092], bone: [0.40, 0.36, 0.29], glow: [0.5, 5.4, 5.0] },
  nest: { ...DARK, back: [0.045, 0.040, 0.044], shell: [0.05, 0.05, 0.05], belly: [0.12, 0.085, 0.085], glow: [1.0, 6.0, 3.8] },
};
