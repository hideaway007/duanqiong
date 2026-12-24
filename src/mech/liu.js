// 「流霞」：第三版的淡紫珠光机。曲面放样的修长人形，极速时折叠成飞行形态，六翼只在变形和出招时具现。
import { finish } from './finish.js';
import { sym } from './pose.js';
import { rig } from './kit.js';

const WING_L = [8.4, 9.8, 7.2];

// [名称, 父骨骼, 绝对位置]
const J = [
  ['root', null, [0, 0, 0]], ['body', 'root', [0, 10, 0]], ['pelvis', 'body', [0, 9.5, 0]], ['waist', 'pelvis', [0, 10.35, 0]], ['chest', 'waist', [0, 11.5, 0]],
  ['head', 'chest', [0, 15.45, 0.12]], ['skB', 'pelvis', [0, 9.75, -0.8]], ['pack', 'chest', [0, 13.7, -0.95]],
  ['gun', 'pack', [-1.75, 14.7, -2.0]], ['gunB', 'gun', [-1.75, 14.7, 1.1]],
];
const PAIR = [
  ['pad', 'chest', [2.0, 14.7, -0.05]], ['sh', 'chest', [2.12, 14.3, 0]], ['el', 'sh', [2.42, 11.4, -0.05]], ['ha', 'el', [2.52, 8.5, 0.05]],
  ['skF', 'pelvis', [0.72, 9.75, 0.72]], ['skS', 'pelvis', [1.32, 9.7, 0]], ['th', 'pelvis', [0.95, 9.0, 0]], ['kn', 'th', [1.08, 5.1, 0.12]], ['an', 'kn', [1.14, 1.3, -0.12]],
  ['w1', 'pack', [0.62, 14.6, -1.45]], ['w2', 'pack', [0.74, 13.9, -1.55]], ['w3', 'pack', [0.62, 13.1, -1.45]],
];
const RIG = rig(J, PAIR, [-2.52, 7.75, 0.3]);

const mechMaterial = (u) => finish({ key: 'mech-liu', tint: '7.0,3.0,4.6', uniforms: u,
  body: /* glsl */`
  float pearl = step(3.5, cls)*step(cls, 4.5), cryst = step(4.5, cls), bare = step(0.5, cls)*step(cls, 1.5), fr0 = step(1.5, cls)*step(cls, 2.5), cav = smoothstep(0.80, 0.22, ao); vec3 vd = normalize(vViewPosition); float fr = 1.0 - max(dot(normalize(vNormal), vd), 0.0);
  // 珠光：正看是淡紫，侧看转向粉金；底下有极淡的流云纹
  float cloud = texture2D(uNoise, q*vec2(0.35, 0.12) + g1*0.35).g; mc *= 0.90 + 0.16*g1 + 0.10*(cloud - 0.4)*pearl; float lum = dot(mc, vec3(0.333)); mc = mix(mc, mix(vec3(0.46,0.40,0.98), vec3(1.00,0.52,0.66), smoothstep(0.30, 0.90, fr))*(lum*1.7 + 0.03), pearl*(0.14 + 0.46*fr)); mM = mix(mM, 0.52, pearl); mR += pearl*(0.05*cloud + 0.10*cav);
  mc = mix(mc, mc*vec3(0.34,0.28,0.44), cav*(0.55 + 0.3*g2)); mc *= 1.0 + bev*(0.22*pearl + 0.35*bare + 0.6*fr0); mR -= bev*0.06; mR += (bare + fr0)*0.14*(g2 - 0.4);
  // 晶体：边缘亮、中心深，像里面含着光
  if(cryst > 0.5){ mc *= 0.35 + 0.4*fr; mR = 0.05; }`,
  end: /* glsl */`{ vec3 vd = normalize(vViewPosition), wn = inverseTransformDirection(normal, viewMatrix), wv = normalize(vWP - cameraPosition); float fr = 1.0 - max(dot(normal, vd), 0.0), sn = max(dot(wv, SUND), 0.0), bk = pow(sn, 5.0), a = clamp(vA.y, 0.0, 1.0), cls = floor(vM.z*7.97 + 0.5), cryst = step(4.5, cls);
    if(cryst > 0.5){ float k = vA.z*8.0; outgoingLight = diffuseColor.rgb*0.15 + vec3(0.42,0.16,1.0)*(0.35 + 0.9*pow(fr, 1.5))*(0.35 + k*uGlow*0.28) + vec3(1.0,0.62,0.95)*pow(fr, 4.0)*0.9; }
    else if(vA.z < 0.003){
      outgoingLight *= 0.40 + 0.60*a; outgoingLight += diffuseColor.rgb*mix(vec3(0.08,0.085,0.16), vec3(0.40,0.29,0.50), bk)*(0.65 + 0.5*wn.y)*a;
      // 逆光：甲片染上晚霞，朝阳的边缘勾出金线
      outgoingLight = mix(outgoingLight, outgoingLight*vec3(0.98,0.80,0.92) + vec3(0.020,0.005,0.018)*a, bk*0.7); float side = smoothstep(-0.45, 0.55, dot(wn, SUND)); outgoingLight += vec3(4.6,1.9,0.55)*pow(fr, 5.0)*(0.06 + 0.9*bk)*(0.15 + side)*a*smoothstep(0.0, 0.10, vA.x)*mix(1.0, 0.45, smoothstep(22.0, 42.0, length(vViewPosition))); outgoingLight += vec3(0.32,0.24,0.66)*pow(fr, 3.0)*(1.0 - bk)*0.55*a;
      // 光核照亮周围的甲片；开火时整个机身被映成金色
      vec3 l = uCore.xyz - vWP; float d2 = dot(l, l); outgoingLight += (diffuseColor.rgb*0.8 + 0.12)*vec3(1.0,0.56,0.26)*uCore.w*(0.10 + 0.90*max(dot(wn, l)*inversesqrt(d2 + 0.01), 0.0))/(1.0 + d2*0.55)*a; outgoingLight += (diffuseColor.rgb + 0.08)*vec3(1.0,0.60,0.20)*uLit*(0.35 + 0.65*max(dot(wn, normalize(vec3(0.0,0.25,0.0) - wv*0.4)), 0.0) + fr*fr)*a;
      // 珠光面映出天光：一道地平线亮带、两处柔光
      vec3 r = reflect(-vd, normal); float y = r.y + 0.08*sin(r.x*3.4 + 0.6), up = smoothstep(-0.05, 0.85, y); vec3 ch = vec3(0.52,0.44,0.86)*up*up + vec3(1.5,0.80,0.62)*smoothstep(0.085, 0.0, abs(y - 0.20))*(0.35 + 0.65*smoothstep(-0.5, 0.6, r.x)); float k1 = max(dot(r, normalize(vec3(0.50,0.72,0.48))), 0.0), k2 = max(dot(r, normalize(vec3(-0.85,0.25,0.46))), 0.0); ch += vec3(3.2,2.6,3.0)*pow(k1, 60.0) + vec3(2.0,1.0,0.7)*pow(k2, 40.0); outgoingLight += ch*mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))), 0.25)*(1.0 - 0.6*bk)*smoothstep(0.25, 0.5, metalnessFactor)*(1.0 - roughnessFactor)*(0.25 + 0.75*a); }
    outgoingLight += uHot*(0.10 + fr*fr); }` });

// ================= 姿态 =================
const W_FOLD = { w1: [17, 0, 15], w2: [20, 0, 25], w3: [13, 0, 6] };
const W_HALF = { w1: [30, 0, 40], w2: [25, 0, 27], w3: [18, 0, 13] };
const W_OPEN = { w1: [26, 0, 128], w2: [24, 0, 98], w3: [22, 0, 66] };
const W_SWEEP = { w1: [30, 0, 62], w2: [26, 0, 42], w3: [22, 0, 22] };
const W_JET = { w1: [6, 0, 76], w2: [3, 0, 52], w3: [24, 0, 26] };
const GUN0 = { gun: [-150, 0, 6], rifle: [28, 0, 0] };

const mk = (sy, ex = {}) => ({ ...sym({ pad: [0, 0, 0], ...GUN0, ...sy }), ...ex });
export const POSES = {
  stand: mk({ ...W_FOLD, sh: [8, 0, 11], el: [-26, 0, 0], ha: [0, 0, 0], th: [-10, -8, 7], kn: [16, 0, 0], an: [-7, 0, -6], chest: [2, 0, 0], head: [-2, 0, 0], skF: [-6, 0, 0], skS: [0, 0, 4], skB: [4, 0, 0] }),
  // 悬停：一腿绷直点水，另一腿屈膝后收
  hover: mk({ ...W_HALF, sh: [8, 0, 15], el: [-22, 0, 0], ha: [-6, 0, 0], chest: [3, 0, 0], waist: [-4, 0, 0], head: [-5, 0, 0], skF: [-10, 0, 3], skS: [4, 0, 9], skB: [16, 0, 0], pad: [0, 0, 4] },
    { thL: [-3, -4, 4], knL: [9, 0, 0], anL: [52, 0, 0], thR: [-40, 6, -5], knR: [86, 0, 0], anR: [44, 0, 0] }),
  fly: mk({ ...W_SWEEP, sh: [26, 0, 20], el: [-20, 0, 0], chest: [-5, 0, 0], head: [-26, 0, 0], skF: [-6, 0, 0], skS: [12, 0, 10], skB: [14, 0, 0], pad: [5, 0, 5] },
    { thL: [2, -3, 4], knL: [16, 0, 0], anL: [54, 0, 0], thR: [-22, 4, -4], knR: [58, 0, 0], anR: [48, 0, 0] }),
  boost: mk({ rifle: [40, 0, 0], ...W_SWEEP, sh: [40, 0, 18], el: [-12, 0, 0], chest: [-9, 0, 0], waist: [-6, 0, 0], head: [-44, 0, 0], skF: [-2, 0, 0], skS: [16, 0, 8], skB: [8, 0, 0], pad: [10, 0, 8], th: [8, 0, 3], kn: [10, 0, 0], an: [56, 0, 0] }),
  // 飞行形态：前臂折进机腹成双舱，小腿后收、足尖顺着气流，从飘带之间穿过，六翼展成三角翼
  jet: mk({ gun: [-168, 0, 0], rifle: [10, 0, 0], ...W_JET, sh: [30, 0, 26], el: [-152, 0, 0], ha: [-14, 0, 0], chest: [-12, 0, 0], waist: [-10, 0, 0], head: [-62, 0, 0], skF: [10, 0, 0], skS: [10, 0, 22], skB: [4, 0, 0], pad: [-26, 0, 38], th: [14, 0, 4], kn: [136, 0, 0], an: [58, 0, 0] }),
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
  rifle: { shR: [-84, -46, -4], elR: [-16, 0, 0], haR: [0, 0, 0], shL: [16, 0, 20], elL: [-36, 0, 0], chest: [1, 9, 0], waist: [-2, 3, 0], head: [-2, -20, 0] },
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
  NOZ.push(['pack', [s * 0.54, -1.42, -0.70], [24, 0, 7 * s], 0.62, 'main'], [s > 0 ? 'knL' : 'knR', [0, -2.66, -0.88], [26, 0, 0], 0.36, 'leg'], [s > 0 ? 'anL' : 'anR', [s * 0.03, -1.15, -0.75], [-28, 0, 0], 0.26, 'side']);
  NOZ.push([s > 0 ? 'padL' : 'padR', [s * 0.7, 0.05, 0.85], [-90, 0, 0], 0.34, 'front'], [s > 0 ? 'padL' : 'padR', [s * 0.7, 0.05, -0.85], [90, 0, 0], 0.34, 'back']);
  WING_L.forEach((L, i) => NOZ.push(['w' + (i + 1) + (s > 0 ? 'L' : 'R'), [s * 0.30, -L * 0.30, -0.12], [62, 0, 0], 0.26, 'wing']));
  NOZ.push([s > 0 ? 'thL' : 'thR', [s * 0.13, -4.25, 0.1], [0, 0, 0], 0.78, 'jet']);
}
NOZ.push(['pack', [0, -0.9, -0.95], [16, 0, 0], 0.95, 'jet'], ['pack', [0, 0.1, -0.85], [68, 0, 0], 0.42, 'core']);

export const LIU = {
  id: 'liu', name: '流霞', en: 'DRIFTING HAZE', role: '棱光', line: '珠光轻甲，操纵浮游棱镜、光雨和引力。',
  rig: RIG, forged: true, material: mechMaterial, poses: POSES, act: ACT, noz: NOZ, wingL: WING_L, fold: true, wings: 'summon', gunHide: true, gun: [0, 1.3, 1.7, 5.4], dist: 28, sole: 1.3,
  hot: [1.1, 0.5, 1.3], glow: 5.2, trail: [0.5, 0.19, 0.42], flame: [[1.5, 0.16, 1.05], [5.2, 0.95, 1.7], [11.0, 6.6, 3.6]], dash: { a: [0.8, 0.34, 0.7], b: [5, 3.6, 4.2], c: [2.6, 1.3, 2.3], bars: [[2.8, 1.3, 2.4], [3.4, 1.9, 0.6]] }, eng: [1.0, 0.46, 0.62], ui: { ion: '#e2c4ff', hot: '#c79bff' },
};
