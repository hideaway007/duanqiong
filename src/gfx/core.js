// 写实材质底座：统一的大气透视、特效光源（爆炸点光 + 光束线光）、受损贴图、街道遮蔽。
import * as THREE from 'three';

// 太阳：黄昏时方位角约 243°，正好落在富士山旁边；白天在东南，从侧后方照过来，正对镜头的墙面和机体背部都受光
const dir = (az, el, o = new THREE.Vector3()) => { az *= Math.PI / 180; el *= Math.PI / 180; return o.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); };
export const SUN0 = dir(243, 5.4), SUN1 = dir(132, 38);
// 当前的太阳方向，所有着色器共用。k：0 黄昏，1 白天，中间是太阳走过的弧线
export const SUN = SUN0.clone(), aimSun = (k) => dir(243 - 111 * k, 5.4 + 32.6 * k, SUN);
export const NL = 8, NC = 3;
const arr = (n, F) => Array.from({ length: n }, () => new F());
export const G = {
  sun: { value: SUN }, day: { value: 0 }, skyA: { value: null }, skyB: { value: null }, envB: { value: null }, time: { value: 0 }, dusk: { value: 0 }, night: { value: 0 }, noise: { value: null }, noise3: { value: null }, player: { value: new THREE.Vector3() },
  horizon: { value: null }, dmg: { value: null }, dmgR: { value: new THREE.Vector4(1, 1, 0, 0) }, smoke: { value: null }, res: { value: new THREE.Vector2(1, 1) }, eng: { value: new THREE.Vector4(0, -999, 0, 0) }, engC: { value: new THREE.Vector3(1, 0.46, 0.42) },
  fxP: { value: arr(NL, THREE.Vector4) }, fxC: { value: arr(NL, THREE.Vector3) }, capA: { value: arr(NC, THREE.Vector4) }, capB: { value: arr(NC, THREE.Vector3) }, capC: { value: arr(NC, THREE.Vector3) },
};
export const f3 = (v) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

export const FOG_PARS = /* glsl */`
uniform sampler2D uHorizon; uniform vec3 SUND; uniform float uDay;
vec3 hazeColor(vec3 d){ float u = atan(d.x, d.z)*0.15915494 + 0.5; return textureLod(uHorizon, vec2(u, 0.5), 0.0).rgb; }
// 随高度变薄的霾：沿视线解析积分
vec4 haze(vec3 dir, float dist, float camY){
  const float H = 620.0; float dy = dir.y*dist; float e = exp(-max(camY, 0.0)/H);
  float m = abs(dy) < 1.0 ? e : e*(1.0 - exp(-dy/H))*H/dy;
  float k = 1.0 - exp(-dist*m/mix(5600.0, 9000.0, uDay)); return vec4(hazeColor(dir), clamp(k, 0.0, 1.0));
}`;
export const LIGHT_PARS = /* glsl */`
uniform vec4 fxP[${NL}]; uniform vec3 fxC[${NL}]; uniform vec4 capA[${NC}]; uniform vec3 capB[${NC}]; uniform vec3 capC[${NC}];
// 爆炸和光束对任意表面的照明
vec3 fxLight(vec3 p, vec3 n){
  vec3 s = vec3(0.0);
  for(int i=0;i<${NL};i++){ vec3 l = fxP[i].xyz - p; float d2 = dot(l,l), R = fxP[i].w; if(d2 > R*R) continue; float w = 1.0 - d2/(R*R); s += fxC[i]*w*w*(0.25 + 0.75*max(dot(n, l)*inversesqrt(d2 + 1.0), 0.0))/(1.0 + d2*0.0022); }
  for(int i=0;i<${NC};i++){ float R = capA[i].w; if(R < 1.0) continue; vec3 ab = capB[i] - capA[i].xyz; float t = clamp(dot(p - capA[i].xyz, ab)/dot(ab,ab), 0.0, 1.0); vec3 l = capA[i].xyz + ab*t - p; float d2 = dot(l,l); if(d2 > R*R) continue; float w = 1.0 - d2/(R*R); s += capC[i]*w*w*(0.2 + 0.8*max(dot(n, l)*inversesqrt(d2 + 1.0), 0.0))/(1.0 + sqrt(d2)*0.03); }
  return s;
}`;
export const HASH = /* glsl */`
float h11(float p){ p = fract(p*0.1031); p *= p + 33.33; return fract(p*(p + p)); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float h31(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
float bayer(vec2 p){ ivec2 q = ivec2(p) & 3; int v = ((q.x ^ q.y) & 1)*8 + (q.y & 1)*4 + (((q.x ^ q.y) >> 1) & 1)*2 + ((q.y >> 1) & 1); return (float(v)+0.5)/16.0; }`;

export function installFog() {
  // 环境反射也有黄昏和白天两套，按白天程度混合；在两端时只取一套，没有额外开销
  const E = THREE.ShaderChunk.envmap_physical_pars_fragment, M = E.replaceAll('textureLod( envMap,', 'envMix('); if (M === E) throw new Error('three 的环境反射代码变了，白天模式的反射混合需要跟着改');
  THREE.ShaderChunk.envmap_physical_pars_fragment = `#ifdef ENVMAP_TYPE_PMREM\nuniform samplerCube uEnvB; uniform float uEnvK; vec4 envMix(vec3 d, float l){ vec4 c = vec4(0.0); if(uEnvK < 0.999) c += textureLod(envMap, d, l)*(1.0 - uEnvK); if(uEnvK > 0.001) c += textureLod(uEnvB, d, l)*uEnvK; return c; }\n#endif\n` + M;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vWP;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vWP = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vWP;\n${FOG_PARS}\n#endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n { vec3 fr = vWP - cameraPosition; float fd = length(fr); vec4 hz = haze(fr/fd, fd, cameraPosition.y); gl_FragColor.rgb = mix(gl_FragColor.rgb, hz.rgb, hz.a); }\n#endif';
}

// 所有写实材质的工厂。片元里可写：diffuseColor.rgb、mR（粗糙度）、mM（金属度）、mAO、mE（自发光）、mN（视空间法线偏移）
export function pbr(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide, flatShading: !!o.flat });
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset * 4; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.time, uNoise: G.noise, uPlayer: G.player, uHorizon: G.horizon, SUND: G.sun, uDay: G.day, uEnvB: G.envB, uEnvK: G.day, uDmg: G.dmg, uDmgR: G.dmgR, fxP: G.fxP, fxC: G.fxC, capA: G.capA, capB: G.capB, capC: G.capC }, o.uniforms || {});
    let v = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;\n${o.vertPars || ''}`);
    if (o.vertNormal) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vertNormal}`);
    if (o.vertMain) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vertMain}`);
    s.vertexShader = v;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform sampler2D uNoise, uDmg; uniform vec3 uPlayer; uniform vec4 uDmgR; float mR, mM, mAO; vec3 mE, mN;\n${HASH}`)
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${LIGHT_PARS}\n${o.fragPars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n mR = roughness; mM = metalness; mAO = 1.0; mE = vec3(0.0); mN = vec3(0.0);\n${o.fragColor || ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + mN);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mE;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= mAO; reflectedLight.indirectSpecular *= mAO;\n reflectedLight.directDiffuse += fxLight(vWP, inverseTransformDirection(normal, viewMatrix)) * diffuseColor.rgb;')
      .replace('#include <opaque_fragment>', `${o.fragEnd || ''}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'pbr-' + (o.key || 'base');
  return m;
}
// 与 pbr 顶点变换一致的阴影深度材质
export function depthMat(o) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTime: G.time }, o.uniforms || {}); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;\n#define DEPTH_ONLY\n${o.vertPars || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vec3 objectNormal = normal;\n ${o.vertNormal || ''}\n${o.vertMain || ''}`); };
  m.customProgramCacheKey = () => 'depth-' + o.key; return m;
}
