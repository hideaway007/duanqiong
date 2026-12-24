// 流霞和白鸢共用的表面处理：读取烘焙好的遮蔽和棱边距离，做出甲缝积灰、倒角磨亮、漆面深浅。
import { pbr } from '../gfx/core.js';

// 远处三角形比像素还小，普通插值会取到三角形外面的值，产生黑点亮点；所以用质心采样，并把遮蔽夹在 0～1
const VERT = 'attribute vec4 aA, aM; centroid varying vec4 vA; varying vec3 vM, vBP, vBN; uniform float uSway;';
const FRAG = 'centroid varying vec4 vA; varying vec3 vM, vBP, vBN; uniform float uGlow, uGlt, uLit; uniform vec3 uHot; uniform vec4 uCore;';
// 片元里可用：mc 颜色，cls 材质类别，ed 到硬棱的距离（米），ao 遮蔽，q 斜投影坐标（处处连续，没有切换投影面的接缝），g1～g3 三层噪声，vis 细节可见度，bev 倒角处为 1
const head = (tint) => /* glsl */`{
  { float band = floor(gl_FragCoord.y/3.0), tk = floor(uTime*36.0); float hb = h21(vec2(band*0.37, tk)); if(uGlt > 0.01 && hb < uGlt*0.62) discard; if(uGlt > 0.01 && hb < uGlt*0.62 + 0.10) mE += vec3(${tint})*uGlt; }
  vec3 mc = diffuseColor.rgb; float gl = vA.z*8.0; mM = vM.x; mR = vM.y; if(gl > 0.02){ diffuseColor.rgb = mc*0.1; mE += mc*gl*uGlow; mR = 0.2; } else {
  float cls = floor(vM.z*7.97 + 0.5), ed = clamp(vA.x, 0.0, 1.0)*0.25, ao = clamp(vA.y, 0.0, 1.0); vec2 q = vec2(vBP.x*0.80 + vBP.z*0.75, vBP.y + vBP.z*0.35 - vBP.x*0.20); vec3 fw = fwidth(vBP); float px = clamp(max(fw.x, max(fw.y, fw.z)), 0.0005, 1.0), vis = 1.0 - smoothstep(0.03, 0.14, px);
  float g1 = texture2D(uNoise, q*0.09 + vBP.x*0.03).r, g2 = texture2D(uNoise, q*0.43).g, g3 = texture2D(uNoise, q*1.7).r, bev = (1.0 - smoothstep(0.004, 0.030, ed))*(1.0 - smoothstep(0.04, 0.16, px));
`;
export const finish = ({ key, tint, body, end, uniforms }) => pbr({ key, vertexColors: true, uniforms, vertPars: VERT, vertMain: 'vA = aA; vM = aM.xyz; vBP = position; vBN = normal; if(aM.w > 0.0){ float w = aM.w*aM.w*(0.35 + 0.65*uSway), k = position.y*0.75 + abs(position.x)*0.5; transformed += vec3(sin(uTime*1.7 + k)*0.62, sin(uTime*2.1 + k*1.3)*0.16, sin(uTime*2.3 + k*1.2 + 1.0)*0.55 - 0.9*uSway)*w + vec3(0.0, 0.0, sin(uTime*21.0 + k*2.0)*0.10)*w*uSway; }', fragPars: FRAG, fragColor: head(tint) + body + '\n  mAO = ao*ao*0.55 + ao*0.45; diffuseColor.rgb = mc; } }', fragEnd: end });
