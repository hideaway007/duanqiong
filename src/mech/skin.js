// 外部高模主体：读取 tools/split-mech.py 写出的二进制（量化顶点 + 三张 WebP 贴图），绑到机体骨架上。
import * as THREE from 'three';
import url from '../data/xuan.bin';
import { pbr } from '../gfx/core.js';
import { XUAN } from './xuan.js';

let D = null;
export async function loadSkin(renderer) {
  const response = await (window.dqBoot?.take('xuan') ?? fetch(url));
  const buf = await response.arrayBuffer(), dv = new DataView(buf), gl = dv.getUint32(0, true), raw = await new Response(new Blob([new Uint8Array(buf, 4, gl)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), hl = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))); let o = 4 + hl; const S = {}; for (const [k, n] of head.sec) { S[k] = raw.slice(o, o + n); o += n; }
  let q = 4 + gl; const tex = {}; await Promise.all(head.tex.map(([k, n]) => { const part = new Uint8Array(buf, q, n); q += n; return createImageBitmap(new Blob([part], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then((im) => { const t = tex[k] = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = k === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; renderer.initTexture(t); }); })); D = { head, S, tex };
}
const FRAG = /* glsl */`{
  { float band = floor(gl_FragCoord.y/3.0), tk = floor(uTime*36.0); float hb = h21(vec2(band*0.37, tk)); if(uGlt > 0.01 && hb < uGlt*0.62) discard; if(uGlt > 0.01 && hb < uGlt*0.62 + 0.10) mE += vec3(7.0,2.2,0.7)*uGlt; }
  vec3 tc = texture2D(uMapC, vSuv).rgb, tm = texture2D(uMapO, vSuv).rgb, tn = texture2D(uMapN, vSuv).xyz*2.0 - 1.0; float mx = max(tc.g, tc.b), lum = dot(tc, vec3(0.3,0.59,0.11));
  sRed = smoothstep(1.9, 3.2, tc.r/(mx + 0.004))*smoothstep(0.020, 0.060, tc.r); sGold = smoothstep(1.25, 1.7, tc.r/(tc.b + 0.01))*smoothstep(0.10, 0.22, lum)*(1.0 - sRed); sLac = (1.0 - smoothstep(0.035, 0.085, lum))*(1.0 - sRed)*(1.0 - sGold);
  mAO = tm.r*tm.r*0.35 + tm.r*0.65; mR = mix(clamp(tm.g*0.82, 0.16, 0.9), clamp(tm.g*0.42, 0.09, 0.4), sLac); mM = mix(max(tm.b, 0.88), 0.96, sLac); mM = mix(mM, 0.10, sRed); mR = mix(mR, 0.34, sRed);
  vec3 c = mix(tc*1.55 + 0.012, tc*1.5 + vec3(0.040,0.036,0.038), sLac); c *= mix(0.42, 1.0, max(smoothstep(0.8, 2.6, vSp.y), sLac)); c = mix(c, vec3(0.88,0.56,0.23)*(0.45 + lum), sGold*0.8); c = mix(c, tc*vec3(1.35,0.82,0.7), sRed); c *= mix(0.45, 1.0, mAO); diffuseColor.rgb = c;
  // 面罩中间的竖光
  float slit = step(15.0, vSp.y)*step(0.3, vSp.z)*(1.0 - smoothstep(0.05, 0.09, abs(vSp.x)))*smoothstep(0.22, 0.50, lum); mE += vec3(1.0,0.80,0.52)*slit*uGlow*0.75;
  // 切线空间法线：用屏幕导数还原切线，不必额外存储
  vec3 nn = normalize(vNormal), d1 = dFdx(-vViewPosition), d2 = dFdy(-vViewPosition); vec2 u1 = dFdx(vSuv), u2 = dFdy(vSuv); vec3 p2 = cross(d2, nn), p1 = cross(nn, d1), tT = p2*u1.x + p1*u2.x, tB = p2*u1.y + p1*u2.y; float im = inversesqrt(max(max(dot(tT,tT), dot(tB,tB)), 1e-20)); mN = normalize(tT*im*tn.x - tB*im*tn.y + nn*max(tn.z, 0.15)) - nn; }`;
const END = /* glsl */`{ vec3 vd = normalize(vViewPosition), wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(vWP - cameraPosition); float fr = 1.0 - max(dot(normal, vd), 0.0), sn = max(dot(wv, SUND), 0.0), bk = pow(sn, 5.0), red = sRed, vGd = sGold*0.6;
    { outgoingLight += diffuseColor.rgb*mix(vec3(0.05,0.055,0.09), vec3(0.09,0.06,0.05), bk)*(0.6 + 0.5*wn.y);
      // 逆光：漆甲沉成近黑，朱红衬里透出光，描金被点亮，轮廓只留一线金边
      outgoingLight = mix(outgoingLight, outgoingLight*vec3(0.78,0.62,0.58) + vec3(0.010,0.004,0.004), bk*0.8); outgoingLight += red*vec3(0.55,0.038,0.010)*(0.04 + 0.80*bk); outgoingLight += vGd*vec3(0.95,0.48,0.13)*(0.06 + 0.55*bk); float side = smoothstep(-0.45, 0.55, dot(wn, SUND)); outgoingLight += vec3(5.0,1.9,0.34)*pow(fr, 6.0)*(0.08 + 1.2*bk)*(0.20 + side);
      // 漆面高光：映出地平线的一道亮带和两处天光，让平面切块分出明暗
      vec3 r = reflect(-vd, normal); float y = r.y + 0.06*sin(r.x*3.4 + 0.6), up = smoothstep(-0.05, 0.85, y); vec3 ch = vec3(0.55,0.50,0.62)*up*up + vec3(2.0,1.05,0.50)*smoothstep(0.10, 0.0, abs(y - 0.18))*(0.35 + 0.65*smoothstep(-0.5, 0.6, r.x)); float k1 = max(dot(r, normalize(vec3(0.50,0.72,0.48))), 0.0), k2 = max(dot(r, normalize(vec3(-0.85,0.25,0.46))), 0.0); ch += vec3(3.4,2.9,2.7)*pow(k1, 40.0) + vec3(2.4,1.1,0.5)*pow(k2, 26.0); outgoingLight += ch*(diffuseColor.rgb*0.9 + 0.02)*(1.0 - 0.55*bk)*(1.0 - roughnessFactor);
      vec3 l = uCore.xyz - vWP; float d2 = dot(l, l); outgoingLight += (diffuseColor.rgb*0.8 + 0.05)*vec3(1.0,0.56,0.26)*uCore.w*(0.10 + 0.90*max(dot(wn, l)*inversesqrt(d2 + 0.01), 0.0))/(1.0 + d2*0.55); outgoingLight += (diffuseColor.rgb + 0.06)*vec3(1.0,0.60,0.20)*uLit*(0.35 + 0.65*max(dot(wn, normalize(vec3(0.0,0.25,0.0) - wv*0.4)), 0.0) + fr*fr); }
    outgoingLight += uHot*(0.10 + fr*fr); }`;
export function skinMesh(u, skeleton) {
  const { head, S, tex } = D, n = head.verts, P = new Uint16Array(S.p), pos = new Float32Array(n * 3), B = new Uint8Array(S.b), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), id = (b) => { const k = head.bones[b & 15], pair = !['pelvis', 'waist', 'chest', 'head'].includes(k); return XUAN.rig.IDX[k + (pair ? (b & 16 ? 'R' : 'L') : '')]; };
  for (let i = 0; i < n * 3; i++) pos[i] = head.lo[i % 3] + P[i] / 65535 * (head.hi[i % 3] - head.lo[i % 3]); for (let i = 0; i < n; i++) { si[i * 4] = id(B[i * 3]); si[i * 4 + 1] = id(B[i * 3 + 1]); sw[i * 4] = B[i * 3 + 2] / 255; sw[i * 4 + 1] = 1 - sw[i * 4]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(S.n), 3, true)); g.setAttribute('aSuv', new THREE.BufferAttribute(new Uint16Array(S.u), 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(S.i), 1));
  const m = new THREE.SkinnedMesh(g, pbr({ key: 'skin-xuan', uniforms: { ...u, uMapC: { value: tex.color }, uMapO: { value: tex.orm }, uMapN: { value: tex.normal } }, vertPars: 'attribute vec2 aSuv; varying vec2 vSuv; varying vec3 vSp;', vertMain: 'vSuv = aSuv; vSp = position;', fragPars: 'varying vec2 vSuv; varying vec3 vSp; uniform sampler2D uMapC, uMapO, uMapN; uniform float uGlow, uGlt, uLit; uniform vec3 uHot; uniform vec4 uCore; float sRed = 0.0, sGold = 0.0, sLac = 0.0;', fragColor: FRAG, fragEnd: END })); m.bind(skeleton, new THREE.Matrix4()); return m;
}
