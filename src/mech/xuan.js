// 「玄扇」：主体是用 Tripo 生成、再烘焙减面的高精度模型（src/data/xuan.bin），扇翼、裙甲、关节和手中铁扇由代码生成，因为它们要逐片运动。
import * as THREE from 'three';
import { pbr } from '../gfx/core.js';
import { DEG } from '../util.js';
import { sym } from './pose.js';
import { rig, Builder, ell, cyl, tor, fan, lam, hull, rod, mixp, V } from './kit.js';
import { skinMesh } from './skin.js';

const C = { L: 0x353133, R: 0x96160a, F: 0x7d7873, K: 0x2c2a2d, G: 0xdaa24a, C: 0xffdcae };
// 每种材质的 [金属度, 粗糙度]；0.42 是黑漆的标记，0.05 是朱红的标记，着色器据此分别处理
const MR = { L: [0.42, 0.10], R: [0.05, 0.36], F: [0.97, 0.33], K: [0.90, 0.36], G: [1, 0.20], C: [0, 0.3] };

// 骨骼位置来自 tools/split-mech.py 对主体模型的测量
const J = [
  ['root', null, [0, 0, 0]], ['body', 'root', [0, 10, 0]], ['pelvis', 'body', [0, 11.0, 0.1]], ['waist', 'pelvis', [0, 12.0, 0.1]], ['chest', 'waist', [0, 12.6, 0.1]],
  ['head', 'chest', [0, 15.65, -0.15]], ['skB', 'pelvis', [0, 11.35, -0.42]], ['pack', 'chest', [0, 13.7, -1.05]],
  ['gun', 'pack', [-1.75, 14.7, -2.0]], ['gunB', 'gun', [-1.75, 14.7, 1.1]],
];
const PAIR = [
  ['pad', 'chest', [1.60, 14.6, -0.55]], ['sh', 'chest', [1.83, 14.02, -0.55]], ['el', 'sh', [1.853, 11.701, -0.66]], ['ha', 'el', [1.83, 9.068, -0.41]],
  ['skF', 'pelvis', [0.66, 11.30, 0.66]], ['skS', 'pelvis', [1.22, 11.30, 0.10]], ['th', 'pelvis', [0.98, 10.85, 0.10]], ['kn', 'th', [1.073, 6.847, -0.17]], ['an', 'kn', [0.98, 1.305, -0.45]],
  ['w1', 'pack', [1.39, 14.33, -1.66]], ['w2', 'pack', [1.39, 14.33, -1.80]], ['w3', 'pack', [1.39, 14.33, -1.94]],
];
const RIG = rig(J, PAIR, [-1.75, 8.35, -0.30]);
export const WING_L = [6.6, 7.0, 6.2];

function buildParts() {
  const B = new Builder(RIG, C, MR), X = V(1, 0, 0), Zv = V(0, 0, 1), Yv = V(0, 1, 0), FL = { ns: 0.985 };
  // 一片黑漆甲加一层朱红衬里，衬里从下沿露出来
  const LM = (fn, j, p, [w0, w1, L], { yaw = 0, tilt = 0, roll = 0, sk = 0, h = 0.1, t = 0.06, red = 1 } = {}) => { const tf = (g, dz = 0, dy = 0) => g.translate(0, dy, dz).rotateZ(roll * DEG).rotateX(tilt * DEG).rotateY(yaw * DEG); B[fn](j, tf(lam(w0, w1, L, sk, h, t)), { p, col: 'L', ...FL }); if (red) B[fn](j, tf(lam(w0 * 0.95, w1 * 1.02, L, sk, 0.02, 0.03), -t - 0.05, -L * 0.09), { p, col: 'R', ...FL }); };
  // 绕肢体一圈放置：ac 0 朝外侧，90 朝正面，270 朝背面
  const AR = (fn, j, y, ac, R, [d0, d1, dl], o = {}, q = j === 'sh' || j === 'el' ? 1.22 : 1.08, dim = [d0 * q, d1 * q, dl]) => LM(fn, j, [(o.cx || 0) + Math.cos(ac * DEG) * R, y, (o.cz || 0) + Math.sin(ac * DEG) * R], dim, { yaw: 90 - ac, ...o });
  const PS = (fn, j, a, b, r) => { const m = mixp(a, b, 0.55); B[fn](j, rod(a, m, r * 1.55), { col: 'K' }); B[fn](j, rod(mixp(a, b, 0.5), b, r), { col: 'F' }); B[fn](j, rod(mixp(a, b, 0.52), mixp(a, b, 0.57), r * 1.9), { col: 'F' }); };
  const DISC = (fn, j, p, ax, R, d = 0.24) => { B[fn](j, cyl(R, R, d, ax, 24), { p, col: 'K' }); B[fn](j, cyl(R * 0.80, R * 0.80, d * 1.35, ax, 24), { p, col: 'F' }); B[fn](j, cyl(R * 0.36, R * 0.36, d * 1.7, ax, 12), { p, col: 'K' }); for (const s of [1, -1]) { const g = tor(R * 0.58, R * 0.06); if (ax === 'x') g.rotateY(Math.PI / 2).translate(s * d * 0.68, 0, 0); else if (ax === 'y') g.rotateX(Math.PI / 2).translate(0, s * d * 0.68, 0); else g.translate(0, 0, s * d * 0.68); B[fn](j, g, { p, col: 'G' }); } };
  // ---- 关节：主体模型在关节处是切开的，这些球头和轴承填在断面里，弯折时不会看到空洞 ----
  B.pair('sh', ell(0.52, 0.50, 0.50), { p: [-0.06, 0, 0], col: 'K' }); B.pair('sh', cyl(0.24, 0.24, 1.1, 'x'), { p: [-0.42, 0, 0], col: 'F' }); B.pair('el', cyl(0.30, 0.30, 0.86, 'x'), { p: [0, 0.02, 0.02], col: 'F' }); B.pair('el', ell(0.33, 0.36, 0.33), { col: 'K' }); B.pair('ha', ell(0.23, 0.23, 0.23), { p: [0, 0.03, 0], col: 'K' });
  B.pair('th', ell(0.56, 0.52, 0.54), { p: [0, -0.02, 0], col: 'K' }); B.pair('th', cyl(0.26, 0.26, 1.2, 'x'), { p: [-0.35, 0, 0], col: 'F' }); B.pair('kn', ell(0.42, 0.44, 0.42), { p: [0, 0.10, 0.05], col: 'K' }); B.pair('an', ell(0.32, 0.36, 0.32), { p: [0, 0.10, 0.02], col: 'K' }); B.pair('an', cyl(0.19, 0.22, 1.0), { p: [0, 0.45, 0.02], col: 'F' });
  // ---- 肩后两个扇轴，正好套在主体模型背后的圆形接口上 ----
  DISC('both', 'pack', [1.39, 0.63, -0.52], 'z', 0.50, 0.62);
  // ---- 裙甲：前面敞开，露出主体模型的胯和大腿；两侧和背后像长摆，随动作张合 ----
  LM('pair', 'skF', [0.42, 0.42, 0.04], [0.20, 0.30, 1.05], { yaw: 34, tilt: -10, h: 0.10, t: 0.05 }); LM('pair', 'skF', [0.60, -0.10, 0.10], [0.17, 0.26, 1.75], { yaw: 38, tilt: -10, sk: 0.4, h: 0.10, t: 0.05 });
  LM('pair', 'skS', [0.16, 0.42, 0.02], [0.32, 0.44, 1.15], { yaw: 88, tilt: -18, h: 0.13 }); LM('pair', 'skS', [0.42, -0.22, 0.10], [0.24, 0.36, 2.25], { yaw: 84, tilt: -15, sk: -0.3, h: 0.13 }); LM('pair', 'skS', [0.30, -0.12, -0.42], [0.24, 0.38, 2.75], { yaw: 116, tilt: -14, sk: 0.3, h: 0.13 }); LM('pair', 'skS', [0.70, -1.62, -0.28], [0.20, 0.30, 2.35], { yaw: 108, tilt: -13, sk: 0.5, h: 0.11 });
  LM('both', 'skB', [0.34, 0.40, -0.06], [0.27, 0.38, 1.25], { yaw: 168, tilt: -9, h: 0.12 }); LM('both', 'skB', [0.38, -0.34, -0.20], [0.24, 0.36, 3.10], { yaw: 170, tilt: -9, sk: 0.35, h: 0.13 }); LM('both', 'skB', [0.92, -0.14, 0.02], [0.23, 0.34, 2.70], { yaw: 146, tilt: -11, sk: 0.4, h: 0.12 }); LM('both', 'skB', [0.56, -2.15, -0.52], [0.18, 0.27, 2.30], { yaw: 164, tilt: -9, sk: 0.6, h: 0.10 });
  // ---- 扇翼：每根骨头带三片，三根骨头连成一把九片的折扇 ----
  WING_L.forEach((L, i) => { const n = 'w' + (i + 1); for (const k of [-1, 0, 1]) { const a = k * 8.6 * DEG, l = L * (1 - 0.045 * Math.abs(k)), z = k * 0.045; B.pair(n, fan(l * 0.95, 0.30, 0.012).rotateZ(a + 4.3 * DEG).translate(0, 0, z + 0.022), { col: 'R', ...FL }); B.pair(n, fan(l, 0.37).rotateZ(a).translate(0, 0, z), { col: 'L', ...FL }); B.pair(n, hull([V(-0.11, -0.35, 0.09), V(0.11, -0.35, 0.09), V(-0.11, -0.35, -0.09), V(0.11, -0.35, -0.09), V(-0.16, -1.25, 0.10), V(0.16, -1.25, 0.10), V(-0.16, -1.25, -0.10), V(0.16, -1.25, -0.10)]).rotateZ(a).translate(0, 0, z), { col: 'F', ...FL }); B.pair(n, cyl(0.055, 0.055, 0.28, 'z', 8).translate(0, -1.05, 0).rotateZ(a).translate(0, 0, z), { col: 'G' }); } });
  // ---- 右手握着的铁扇：平时合拢，出手时对准目标 ----
  for (let i = 0; i < 9; i++) { const a = (i - 4) * 7.5; B.add('rifle', fan(3.1, 0.13, 0.014).rotateX(-Math.PI / 2).rotateY(a * DEG).translate(0, (i % 2) * 0.03, -0.5), { col: i % 2 ? 'R' : 'L', ns: 0.985 }); } B.add('rifle', cyl(0.10, 0.10, 0.22, 'y', 10), { p: [0, 0, 0.42], col: 'G' });
  return B;
}

const MECH_F = /* glsl */`{
  float vis; { float band = floor(gl_FragCoord.y/3.0), tk = floor(uTime*36.0); float hb = h21(vec2(band*0.37, tk)); if(uGlt > 0.01 && hb < uGlt*0.62) discard; if(uGlt > 0.01 && hb < uGlt*0.62 + 0.10) mE += vec3(7.0,2.2,0.7)*uGlt; }
  vec3 mc = diffuseColor.rgb; mM = vMR.x; mR = vMR.y; if(vGl > 0.01){ diffuseColor.rgb = mc*0.1; mE += mc*vGl*uGlow; mR = 0.2; } else {
  vec3 an = abs(normalize(vBN)); vec2 q = an.x > max(an.y, an.z) ? vBP.zy : an.y > an.z ? vBP.xz : vBP.xy; float px = clamp(max(fwidth(q.x), fwidth(q.y)), 0.0005, 1.0); vis = 1.0 - smoothstep(0.03, 0.12, px);
  float g1 = texture2D(uNoise, q*0.11 + vBP.x*0.03).r, g2 = texture2D(uNoise, q*0.47).g, g3 = texture2D(uNoise, q*2.7).r; float lac = step(0.40, vMR.x)*step(vMR.x, 0.45), red = step(vMR.x, 0.06), steel = 1.0 - max(lac, red);
  // 钢骨架：拉丝和细接缝；黑漆：极浅的手工起伏，零星洒金
  float br = sin(q.x*70.0 + g2*9.0)*0.5 + 0.5; mc *= 1.0 + steel*vis*(br - 0.5)*0.22; mR += steel*(0.12*g1 - 0.04 + 0.06*br*vis); float sm = min(abs(fract(q.y*1.35 + 0.2) - 0.5)/1.35, abs(fract(q.x*1.9 + 0.35) - 0.5)/1.9); float ln = (1.0 - smoothstep(0.007, 0.016 + px, sm))*vis*steel; mc *= 1.0 - 0.65*ln; mAO = 1.0 - 0.5*ln;
  mc *= 1.0 + steel*(g1 - 0.5)*0.35; mR += lac*(0.05*g1 + 0.03*(g2 - 0.5)) + red*0.10*(g2 - 0.5); mc = mix(mc, vec3(0.80,0.52,0.20), lac*vis*smoothstep(0.80, 0.90, g3)*smoothstep(0.50, 0.75, g1)*0.55); mM = mix(mM, 0.96, lac);
  // 描金：按到棱边的距离画线，远处加宽并相应变淡，避免闪烁
  float ed = min(vEd.x, min(vEd.y, vEd.z)), ew = max(0.026, px*0.95), bev = (1.0 - smoothstep(ew*0.5, ew*1.1, ed))*clamp(0.024/ew, 0.0, 1.0)*mix(0.45, 1.0, lac)*(1.0 - 0.45*red); mc = mix(mc, mix(vec3(0.86,0.83,0.80), vec3(0.95,0.64,0.27), max(lac, red)), bev); mM = mix(mM, 1.0, bev); mR = mix(mR, 0.24, bev); vGd = bev*max(lac, red); diffuseColor.rgb = mc; } }`;
const mechMaterial = (u) => pbr({ key: 'mech-xuan', vertexColors: true, uniforms: u, vertPars: 'attribute float aGlow; attribute vec3 aE; attribute vec2 aMR; varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR;', vertMain: 'vGl = aGlow; vBP = position; vBN = normal; vEd = aE; vMR = aMR;', fragPars: 'varying float vGl; varying vec3 vBP, vBN, vEd; varying vec2 vMR; uniform float uGlow, uGlt, uLit; uniform vec3 uHot; uniform vec4 uCore; float vGd = 0.0;', fragColor: MECH_F,
  fragEnd: /* glsl */`{ vec3 vd = normalize(vViewPosition), wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(vWP - cameraPosition); float fr = 1.0 - max(dot(normal, vd), 0.0), sn = max(dot(wv, SUND), 0.0), bk = pow(sn, 5.0), red = vGl < 0.01 ? step(vMR.x, 0.06) : 0.0;
    if(vGl < 0.01){ outgoingLight += diffuseColor.rgb*mix(vec3(0.05,0.055,0.09), vec3(0.09,0.06,0.05), bk)*(0.6 + 0.5*wn.y);
      // 逆光：漆甲沉成近黑，朱红衬里透出光，描金被点亮，轮廓只留一线金边
      outgoingLight = mix(outgoingLight, outgoingLight*vec3(0.78,0.62,0.58) + vec3(0.010,0.004,0.004), bk*0.8); outgoingLight += red*vec3(0.55,0.038,0.010)*(0.04 + 0.80*bk); outgoingLight += vGd*vec3(0.95,0.48,0.13)*(0.06 + 0.55*bk); float side = smoothstep(-0.45, 0.55, dot(wn, SUND)); outgoingLight += vec3(5.0,1.9,0.34)*pow(fr, 6.0)*(0.08 + 1.2*bk)*(0.20 + side);
      // 漆面高光：映出地平线的一道亮带和两处天光，让平面切块分出明暗
      vec3 r = reflect(-vd, normal); float y = r.y + 0.06*sin(r.x*3.4 + 0.6), up = smoothstep(-0.05, 0.85, y); vec3 ch = vec3(0.55,0.50,0.62)*up*up + vec3(2.0,1.05,0.50)*smoothstep(0.10, 0.0, abs(y - 0.18))*(0.35 + 0.65*smoothstep(-0.5, 0.6, r.x)); float k1 = max(dot(r, normalize(vec3(0.50,0.72,0.48))), 0.0), k2 = max(dot(r, normalize(vec3(-0.85,0.25,0.46))), 0.0); ch += vec3(3.4,2.9,2.7)*pow(k1, 40.0) + vec3(2.4,1.1,0.5)*pow(k2, 26.0); outgoingLight += ch*(diffuseColor.rgb*0.9 + 0.02)*(1.0 - 0.55*bk)*step(0.5, metalnessFactor)*(1.0 - roughnessFactor);
      vec3 l = uCore.xyz - vWP; float d2 = dot(l, l); outgoingLight += (diffuseColor.rgb*0.8 + 0.05)*vec3(1.0,0.56,0.26)*uCore.w*(0.10 + 0.90*max(dot(wn, l)*inversesqrt(d2 + 0.01), 0.0))/(1.0 + d2*0.55); outgoingLight += (diffuseColor.rgb + 0.06)*vec3(1.0,0.60,0.20)*uLit*(0.35 + 0.65*max(dot(wn, normalize(vec3(0.0,0.25,0.0) - wv*0.4)), 0.0) + fr*fr); }
    outgoingLight += uHot*(0.10 + fr*fr); }` });

// ================= 姿态 =================
const W_FOLD = { w1: [16, 0, 46], w2: [15, 0, 34], w3: [14, 0, 22] };
const W_HALF = { w1: [20, 0, 112], w2: [18, 0, 87], w3: [16, 0, 62] };
const W_OPEN = { w1: [14, 0, 140], w2: [12, 0, 114], w3: [10, 0, 88] };
const W_SWEEP = { w1: [38, 0, 78], w2: [35, 0, 55], w3: [32, 0, 32] };
const W_JET = { w1: [6, 0, 88], w2: [4, 0, 62], w3: [2, 0, 36] };
const GUN0 = { gun: [-150, 0, 6], rifle: [28, 0, 0] };

const mk = (sy, ex = {}) => ({ ...sym({ pad: [0, 0, 0], ...GUN0, ...sy }), ...ex });
export const POSES = {
  stand: mk({ ...W_FOLD, sh: [8, 0, 11], el: [-26, 0, 0], ha: [0, 0, 0], th: [-10, -8, 7], kn: [16, 0, 0], an: [-7, 0, -6], chest: [2, 0, 0], head: [-2, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 4], skB: [4, 0, 0] }),
  // 悬停：双腿前后错开自然下垂，扇翼半开
  hover: mk({ ...W_HALF, sh: [8, 0, 15], el: [-22, 0, 0], ha: [-6, 0, 0], chest: [3, 0, 0], waist: [-4, 0, 0], head: [-5, 0, 0], skF: [-10, 0, 3], skS: [4, 0, 9], skB: [16, 0, 0], pad: [0, 0, 4] },
    { thL: [7, -4, 5], knL: [14, 0, 0], anL: [40, 0, 0], thR: [-15, 5, -5], knR: [30, 0, 0], anR: [34, 0, 0], skFR: [-22, 0, -3] }),
  fly: mk({ ...W_SWEEP, sh: [26, 0, 20], el: [-20, 0, 0], chest: [-5, 0, 0], head: [-26, 0, 0], skF: [-6, 0, 0], skS: [12, 0, 10], skB: [14, 0, 0], pad: [5, 0, 5] },
    { thL: [2, -3, 4], knL: [16, 0, 0], anL: [54, 0, 0], thR: [-16, 4, -4], knR: [40, 0, 0], anR: [44, 0, 0], skFR: [-22, 0, 0] }),
  boost: mk({ rifle: [40, 0, 0], ...W_SWEEP, sh: [40, 0, 18], el: [-12, 0, 0], chest: [-9, 0, 0], waist: [-6, 0, 0], head: [-44, 0, 0], skF: [-2, 0, 0], skS: [16, 0, 8], skB: [8, 0, 0], pad: [10, 0, 8], th: [8, 0, 3], kn: [10, 0, 0], an: [56, 0, 0] }),
  // 飞行形态：前臂折进机腹成双舱，小腿收到大腿背面，六翼展成三角翼
  jet: mk({ gun: [-168, 0, 0], rifle: [10, 0, 0], ...W_JET, sh: [30, 0, 26], el: [-152, 0, 0], ha: [-14, 0, 0], chest: [-12, 0, 0], waist: [-10, 0, 0], head: [-62, 0, 0], skF: [10, 0, 0], skS: [10, 0, 16], skB: [34, 0, 0], pad: [-14, 0, 22], th: [16, 0, 8], kn: [157, 0, 0], an: [30, 0, 0] }),
  brake: mk({ ...W_OPEN, sh: [-34, 0, 48], el: [-34, 0, 0], chest: [10, 0, 0], head: [6, 0, 0], skF: [-46, 0, 0], skS: [-10, 0, 30], skB: [34, 0, 0], pad: [-10, 0, 16] },
    { thL: [-66, -6, 8], knL: [54, 0, 0], anL: [4, 0, 0], thR: [-36, 6, -8], knR: [62, 0, 0], anR: [14, 0, 0] }),
  rise: mk({ ...W_SWEEP, sh: [12, 0, 16], el: [-18, 0, 0], head: [-14, 0, 0], chest: [-4, 0, 0], th: [3, 0, 4], kn: [10, 0, 0], an: [46, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 10], skB: [6, 0, 0] }),
  sink: mk({ w1: [10, 0, 150], w2: [10, 0, 128], w3: [10, 0, 98], sh: [-8, 0, 54], el: [-46, 0, 0], chest: [6, 0, 0], head: [10, 0, 0], skF: [-34, 0, 0], skS: [0, 0, 28], skB: [28, 0, 0] },
    { thL: [-52, -8, 10], knL: [70, 0, 0], anL: [12, 0, 0], thR: [-26, 8, -10], knR: [58, 0, 0], anR: [18, 0, 0] }),
  crouch: mk({ ...W_HALF, sh: [-14, 0, 38], el: [-52, 0, 0], chest: [30, 0, 0], waist: [14, 0, 0], head: [-26, 0, 0], skF: [-58, 0, 0], skS: [0, 0, 26], skB: [20, 0, 0] },
    { thL: [-92, -14, 12], knL: [112, 0, 0], anL: [-20, 0, 0], thR: [-46, 14, -14], knR: [110, 0, 0], anR: [-8, 0, 0], shR: [-62, 0, -12], elR: [-14, 0, 0] }),
};

// 动作姿态：只覆盖列出的关节
export const ACT = {
  // 掌炮速射：单臂平举，腿保持悬停或飞行姿态
  rifle: { shR: [-84, -46, -4], elR: [-16, 0, 0], haR: [0, 0, 0], shL: [16, 0, 20], elL: [-36, 0, 0], chest: [1, 9, 0], waist: [-2, 3, 0], head: [-2, -20, 0], w1R: [22, 0, -166], w2R: [20, 0, -146], w3R: [18, 0, -126] }, // 右扇上抬，给平举的手臂让位
  // 光波：双臂与六翼后引蓄势，再整体前甩
  waveA: { ...sym({ sh: [38, 0, 74], el: [-46, 0, 0], w1: [-34, 0, 128], w2: [-38, 0, 100], w3: [-34, 0, 70], skS: [0, 0, 26] }), rifle: [80, 0, 0], chest: [-22, 0, 0], waist: [-10, 0, 0], head: [10, 0, 0] },
  waveB: { ...sym({ sh: [-74, -34, 10], el: [-10, 0, 0], w1: [66, 0, 118], w2: [62, 0, 92], w3: [58, 0, 64], skF: [-30, 0, 0] }), rifle: [10, 0, 0], chest: [26, 0, 0], waist: [12, 0, 0], head: [-26, 0, 0] },
  missile: { ...sym({ sh: [-16, 0, 66], el: [-34, 0, 0], pad: [-16, 0, 34], skS: [0, 0, 34], skF: [-40, 0, 6], ...W_OPEN }), chest: [16, 0, 0], waist: [8, 0, 0], head: [-16, 0, 0] },
  cannon: { gun: [0, 0, 0], shR: [-104, 6, -8], elR: [-52, 0, 0], shL: [-26, 0, 52], elL: [-46, 0, 0], chest: [4, 10, 0], waist: [2, 4, 0], head: [-2, -10, 0], padR: [0, 0, -36], ...sym(W_OPEN) },
  ultA: { ...sym({ sh: [-10, 0, 96], el: [-20, 0, 0], ha: [0, 0, 0], ...W_OPEN }), chest: [-18, 0, 0], waist: [-6, 0, 0], head: [-10, 0, 0] },
  ultB: { ...sym({ sh: [-92, -22, 4], el: [-18, 0, 0] }), gun: [0, 0, 0], chest: [12, 0, 0], waist: [6, 0, 0], head: [-8, 0, 0], padR: [0, 0, -36] },
};
// ================= 喷口 =================
// [骨骼, 位置, 角度, 大小, 分组]
const NOZ = [];
for (const s of [1, -1]) {
  NOZ.push(['pack', [s * 0.77, -0.30, -0.24], [30, 0, 5 * s], 0.62, 'main'], [s > 0 ? 'knL' : 'knR', [0, -2.75, -0.62], [26, 0, 0], 0.34, 'leg'], [s > 0 ? 'anL' : 'anR', [0, -0.75, -0.62], [-28, 0, 0], 0.26, 'side']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 0.7, -0.1, 0.85], [-90, 0, 0], 0.34, 'front'], [s > 0 ? 'padL' : 'padR', [s * 0.7, -0.1, -0.85], [90, 0, 0], 0.34, 'back']);
  WING_L.forEach((L, i) => NOZ.push(['w' + (i + 1) + (s > 0 ? 'L' : 'R'), [s * 0.30, -L * 0.30, -0.12], [62, 0, 0], 0.26, 'wing']));
  NOZ.push([s > 0 ? 'thL' : 'thR', [s * 0.1, -4.2, -0.2], [0, 0, 0], 0.74, 'jet']);
}
NOZ.push(['pack', [0, -0.9, -0.55], [20, 0, 0], 0.85, 'jet']);

export const XUAN = {
  id: 'xuan', name: '玄扇', en: 'LACQUER FAN', role: '扇舞', line: '黑漆折扇翼，以飞羽、火鸟和天降巨扇作战。',
  rig: RIG, build: buildParts, material: mechMaterial, skin: skinMesh, poses: POSES, act: ACT, noz: NOZ, wingL: WING_L, fold: true, wings: 'always', gunHide: true, gun: [0, 1.3, 1.7, 5.4], dist: 30, sole: 1.36,
  hot: [0.55, 0.15, 0.05], glow: 5.2, trail: [0.5, 0.19, 0.13], flame: [[1.7, 0.10, 0.03], [5.8, 1.10, 0.18], [11.0, 6.6, 3.6]], dash: { a: [0.9, 0.34, 0.12], b: [5, 3.6, 2.2], c: [2.8, 1.25, 0.5], bars: [[2.9, 0.46, 0.16], [3.4, 1.9, 0.6]] }, eng: [1.0, 0.46, 0.30], ui: { ion: '#ffcdb0', hot: '#ff8a5c' },
};
