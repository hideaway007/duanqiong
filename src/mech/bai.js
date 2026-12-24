// 「白鸢」：第二版的六翼重炮机。灰白、深蓝、暗红涂装，所有装甲由凸多面体拼成。
import { finish } from './finish.js';
import { sym } from './pose.js';
import { rig } from './kit.js';

// [名称, 父骨骼, 绝对位置]
const J = [
  ['root', null, [0, 0, 0]], ['body', 'root', [0, 10, 0]], ['pelvis', 'body', [0, 9.4, 0]], ['waist', 'pelvis', [0, 10.3, 0]], ['chest', 'waist', [0, 11.5, 0]],
  ['head', 'chest', [0, 15.75, 0.15]], ['skB', 'pelvis', [0, 9.7, -0.95]], ['pack', 'chest', [0, 13.6, -1.6]],
  ['gun', 'pack', [-2.0, 15.0, -2.5]], ['gunB', 'gun', [-2.0, 15.0, 0.6]],
];
const PAIR = [
  ['pad', 'chest', [2.6, 15.0, 0]], ['sh', 'chest', [2.75, 14.5, 0]], ['el', 'sh', [3.05, 11.5, 0]], ['ha', 'el', [3.12, 8.2, 0.05]],
  ['skF', 'pelvis', [0.95, 9.75, 0.95]], ['skS', 'pelvis', [1.95, 9.7, 0]], ['th', 'pelvis', [1.3, 9.0, 0]], ['kn', 'th', [1.45, 5.2, 0.15]], ['an', 'kn', [1.55, 1.3, -0.1]],
  ['w1', 'pack', [1.35, 14.9, -2.5]], ['w2', 'pack', [1.55, 13.9, -2.7]], ['w3', 'pack', [1.35, 12.9, -2.5]],
];
const RIG = rig(J, PAIR, [-3.07, 7.25, 0.4]);

const mechMaterial = (u) => finish({ key: 'mech-bai', tint: '1.4,3.2,7.0', uniforms: u,
  body: /* glsl */`
  float paint = step(cls, 0.5), bare = step(0.5, cls)*step(cls, 1.5), fr0 = step(1.5, cls)*step(cls, 2.5), cav = smoothstep(0.80, 0.22, ao);
  // 漆面：大片极淡的深浅，甲缝和背光的凹处积灰
  mc *= 0.95 + 0.09*g1; mR += paint*(0.10*smoothstep(0.40, 0.8, g1) + 0.12*cav) - paint*0.07;
  mc = mix(mc, mc*vec3(0.40,0.37,0.36), cav*(0.50 + 0.25*g1)*mix(0.55, 0.95, paint));
  // 倒角：漆被磨薄，零星露出底下的金属；裸金属的棱更亮
  float wear = smoothstep(0.58, 0.86, g3*0.45 + g2*0.55 + bev*0.08)*(1.0 - smoothstep(0.001, 0.009, ed))*smoothstep(0.10, 0.03, px)*paint; mc = mix(mc, mc*1.08 + 0.02, bev*paint*0.7); mc = mix(mc, mc*0.55 + vec3(0.10,0.10,0.11), wear*0.4); mM = mix(mM, 0.6, wear); mR = mix(mR, 0.36, wear); mc *= 1.0 + bev*(bare*0.25 + fr0*0.55); mR -= bev*(bare + fr0)*0.08;
  // 骨架和裸金属：表面氧化的深浅
  mR += (bare + fr0)*0.16*(g2 - 0.4); mc *= 1.0 + (bare + fr0)*0.10*(g1 - 0.45);`,
  end: /* glsl */`{ vec3 vd = normalize(vViewPosition), wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(vWP - cameraPosition); float fr = 1.0 - max(dot(normal, vd), 0.0), bk = pow(max(dot(wv, SUND), 0.0), 5.0), a = clamp(vA.y, 0.0, 1.0); if(vA.z < 0.003){
      outgoingLight *= 0.42 + 0.58*a; outgoingLight += diffuseColor.rgb*vec3(0.15,0.16,0.22)*(0.7 + 0.5*wn.y)*a;
      // 逆光飞行时，朝阳的边缘勾一线暖光；胸口和推进器的冷光映在附近甲片上
      float side = smoothstep(-0.45, 0.55, dot(wn, SUND)); outgoingLight += vec3(3.6,1.7,0.55)*pow(fr, 5.0)*(0.05 + 0.95*bk)*(0.15 + side)*a*smoothstep(0.0, 0.10, vA.x)*mix(1.0, 0.45, smoothstep(22.0, 42.0, length(vViewPosition))); vec3 l = uCore.xyz - vWP; float d2 = dot(l, l); outgoingLight += (diffuseColor.rgb*0.8 + 0.03)*vec3(0.30,0.66,1.0)*uCore.w*(0.12 + 0.88*max(dot(wn, l)*inversesqrt(d2 + 0.01), 0.0))/(1.0 + d2*0.5)*a; }
    outgoingLight += uHot*(0.10 + fr*fr); }` });

// ================= 姿态 =================
const W_FOLD = { w1: [16, 0, 20], w2: [22, 0, 33], w3: [12, 0, 9] };
const W_HALF = { w1: [20, 0, 102], w2: [22, 0, 68], w3: [18, 0, 36] };
const W_OPEN = { w1: [16, 0, 136], w2: [16, 0, 104], w3: [16, 0, 70] };
const W_SWEEP = { w1: [48, 0, 116], w2: [44, 0, 88], w3: [40, 0, 58] };
const GUN0 = { gun: [-112, 0, 16], rifle: [46, 0, 0] };

const mk = (sy, ex = {}) => ({ ...sym({ pad: [0, 0, 0], ...GUN0, ...sy }), ...ex });
export const POSES = {
  stand: mk({ ...W_FOLD, sh: [8, 0, 11], el: [-26, 0, 0], ha: [0, 0, 0], th: [-10, -8, 7], kn: [16, 0, 0], an: [-7, 0, -6], chest: [2, 0, 0], head: [-2, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 4], skB: [4, 0, 0] }),
  hover: mk({ ...W_HALF, sh: [14, 0, 24], el: [-40, 0, 0], chest: [5, 0, 0], waist: [4, 0, 0], head: [-8, 0, 0], skF: [-24, 0, 4], skS: [0, 0, 20], skB: [22, 0, 0], pad: [0, 0, 8] },
    { thL: [-34, -8, 9], knL: [62, 0, 0], anL: [30, 0, 0], thR: [2, 8, -7], knR: [36, 0, 0], anR: [36, 0, 0] }),
  fly: mk({ gun: [-108, 0, 8], ...W_OPEN, sh: [34, 0, 26], el: [-26, 0, 0], chest: [-6, 0, 0], head: [-26, 0, 0], skF: [-14, 0, 0], skS: [10, 0, 18], skB: [16, 0, 0], pad: [6, 0, 6] },
    { thL: [-14, -4, 6], knL: [38, 0, 0], anL: [42, 0, 0], thR: [10, 4, -6], knR: [22, 0, 0], anR: [44, 0, 0] }),
  boost: mk({ rifle: [72, 0, 0], gun: [-94, 0, 2], ...W_SWEEP, sh: [52, 0, 24], el: [-14, 0, 0], chest: [-10, 0, 0], waist: [-6, 0, 0], head: [-44, 0, 0], skF: [-4, 0, 0], skS: [18, 0, 14], skB: [8, 0, 0], pad: [14, 0, 10], th: [12, 0, 5], kn: [12, 0, 0], an: [48, 0, 0] }),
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
  // 步枪速射：只动上身和翼刃，腿保持飞行姿态
  rifle: { shR: [-82, 8, -10], elR: [-10, 0, 0], haR: [0, 0, 0], shL: [-34, 0, 34], elL: [-58, 0, 0], chest: [2, 12, 0], waist: [0, 5, 0], head: [-2, -14, 0], ...sym(W_OPEN) },
  // 光波：双臂与六翼后引蓄势，再整体前甩
  waveA: { ...sym({ sh: [38, 0, 74], el: [-46, 0, 0], w1: [-34, 0, 128], w2: [-38, 0, 100], w3: [-34, 0, 70], skS: [0, 0, 26] }), rifle: [80, 0, 0], chest: [-22, 0, 0], waist: [-10, 0, 0], head: [10, 0, 0] },
  waveB: { ...sym({ sh: [-74, -34, 10], el: [-10, 0, 0], w1: [66, 0, 118], w2: [62, 0, 92], w3: [58, 0, 64], skF: [-30, 0, 0] }), rifle: [10, 0, 0], chest: [26, 0, 0], waist: [12, 0, 0], head: [-26, 0, 0] },
  missile: { ...sym({ sh: [-16, 0, 66], el: [-34, 0, 0], pad: [-14, 0, 25], skS: [0, 0, 34], skF: [-40, 0, 6], ...W_OPEN }), chest: [16, 0, 0], waist: [8, 0, 0], head: [-16, 0, 0] },
  cannon: { gun: [0, 0, 0], shR: [-104, 6, -8], elR: [-52, 0, 0], shL: [-26, 0, 52], elL: [-46, 0, 0], chest: [4, 10, 0], waist: [2, 4, 0], head: [-2, -10, 0], padR: [0, 0, -36], ...sym(W_OPEN) },
  // 特写是低机位仰拍，所以低头直视镜头，别让高领挡住目镜
  ultA: { ...sym({ sh: [-10, 0, 96], el: [-20, 0, 0], ha: [0, 0, 0], ...W_OPEN }), chest: [-6, 0, 0], waist: [-2, 0, 0], head: [16, 0, 0] },
  ultB: { ...sym({ sh: [-92, -22, 4], el: [-18, 0, 0] }), gun: [0, 0, 0], chest: [12, 0, 0], waist: [6, 0, 0], head: [-8, 0, 0], padR: [0, 0, -36] },
};
// ================= 喷口 =================
// [骨骼, 位置, 角度, 大小, 分组]
const NOZ = [];
for (const s of [1, -1]) {
  NOZ.push(['pack', [s * 1.0, -2.7, -1.6], [28, 0, 5 * s], 0.95, 'main']);
  for (const x of [0.5, -0.4]) NOZ.push([s > 0 ? 'knL' : 'knR', [s * x, -3.45, -1.75], [30, 0, 0], 0.5, 'leg']);
  NOZ.push([s > 0 ? 'skSL' : 'skSR', [s * 1.10, -3.60, -0.42], [14, 0, 9 * s], 0.5, 'side']);
  NOZ.push(['skB', [s * 0.62, -2.08, -1.18], [38, 0, 0], 0.42, 'side']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 1.35, 0.0, 1.6], [-90, 0, 0], 0.6, 'front']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 1.35, 0.0, -1.65], [90, 0, 0], 0.6, 'back']);
  for (const [w, L] of [['w1', 10.4], ['w2', 12.2], ['w3', 9.2]]) NOZ.push([w + (s > 0 ? 'L' : 'R'), [s * 0.5, -L * 0.5, -0.1], [70, 0, 0], 0.42, 'wing']);
}

export const BAI = {
  id: 'bai', name: '白鸢', en: 'WHITE KITE', role: '重炮', line: '六翼、长枪、肩炮，火力最全的一台。',
  rig: RIG, forged: true, material: mechMaterial, poses: { ...POSES, jet: POSES.boost }, act: ACT, noz: NOZ, wingL: [10.4, 12.2, 9.2], fold: false, wings: 'always', gunHide: false, gun: [-0.3, 1.9, 1.6, 6.2], dist: 38, sole: 1.3,
  hot: [0.25, 0.8, 1.9], glow: 4.2, trail: [0.12, 0.38, 1.0], flame: [[0.12, 0.42, 2.6], [0.9, 2.2, 5.6], [5.2, 7.4, 10.5]], dash: { a: [0.34, 0.8, 2.0], b: [4.2, 5.0, 6.4], c: [1.1, 2.2, 4.4], bars: [[1.1, 2.4, 5.2], [3.4, 3.8, 4.6]] }, eng: [0.42, 0.62, 1.0], ui: { ion: '#9fd0ff', hot: '#6db8ff' },
};
