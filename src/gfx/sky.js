// 天空：启动时一次性烘焙。大气用瑞利、米氏、臭氧单次散射积分，云用体积光线步进，富士山在西南地平线。
import * as THREE from 'three';
import { G, SUN, f3 } from './core.js';

const FS = 'varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const ATM = /* glsl */`
const float RE = 6360e3, RA = 6440e3; const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const float BM = 8.5e-6; const vec3 BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);
vec2 sph(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o) - r*r, h = b*b - c; if(h < 0.0) return vec2(1e9,-1e9); h = sqrt(h); return vec2(-b-h, -b+h); }
vec3 dens(float h){ return vec3(exp(-h/8000.0), exp(-h/1200.0), max(0.0, 1.0 - abs(h - 25000.0)/15000.0)); }
vec3 ext(vec3 od){ return exp(-(BR*od.x + BM*1.1*od.y + BO*od.z)); }
vec3 toSun(vec3 p, vec3 s){  float L = sph(p, s, RA).y/10.0; vec3 od = vec3(0.0); for(int i=0;i<10;i++){ vec3 q = p + s*L*(float(i)+0.5); od += dens(max(length(q) - RE, 0.0))*L; } return od; }
vec3 atmo(vec3 d, vec3 s){
  vec3 o = vec3(0.0, RE + 60.0, 0.0); d.y = max(d.y, 0.0015); d = normalize(d); float L = sph(o, d, RA).y; vec3 od = vec3(0.0), R = vec3(0.0), M = vec3(0.0); float t0 = 0.0;
  for(int i=0;i<64;i++){ float t1 = L*pow(float(i+1)/64.0, 2.2), dt = t1 - t0; vec3 p = o + d*(t0 + dt*0.5); float h = length(p) - RE; vec3 q = dens(h); od += q*dt*0.5; vec3 sod = toSun(p, s); if(sod.x < 1e8){ vec3 T = ext(od + sod); R += T*q.x*dt; M += T*q.y*dt; } od += q*dt*0.5; t0 = t1; }
  float mu = dot(d, s), pr = 0.0597*(1.0 + mu*mu); const float g = 0.78; float pm = 0.1194*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(1.0+g*g-2.0*g*mu, 1.5));
  // 多次散射的近似：黄昏时给阴影侧补一层蓝
  vec3 ms = (R*BR*0.055 + M*BM*0.03) + vec3(0.0011,0.0021,0.0046)*exp(-max(d.y,0.0)*1.6)*0.05;
  vec3 phy = (R*BR*pr + M*BM*pm + ms)*26.0;
  // 按参考的浓烈黄昏配色：太阳周围亮金，向外过渡到橙、砖红，背光侧沉到暗绯红和紫
  float sd = dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(s.x, 0.0, s.z))), h = max(d.y, 0.0), a = smoothstep(-0.35, 1.0, sd), a2 = a*a; float an = acos(clamp(mu, -1.0, 1.0));
  vec3 hor = mix(vec3(0.40,0.085,0.045), mix(vec3(1.05,0.21,0.030), vec3(2.05,0.52,0.020), a2), a), mid = mix(vec3(0.21,0.050,0.050), mix(vec3(0.62,0.125,0.036), vec3(1.35,0.33,0.022), a2), a), hi = mix(vec3(0.075,0.030,0.062), vec3(0.62,0.17,0.040), a2), zen = mix(vec3(0.030,0.022,0.060), vec3(0.17,0.055,0.055), a);
  vec3 g3 = mix(hor, mid, smoothstep(0.0, 0.20, h)); g3 = mix(g3, hi, smoothstep(0.14, 0.50, h)); g3 = mix(g3, zen, smoothstep(0.42, 0.98, h)); g3 += vec3(1.05,0.36,0.018)*exp(-an/0.26) + vec3(3.4,1.9,0.34)*exp(-an/0.075);
  return mix(phy*vec3(1.0,0.62,0.55), g3, 0.92);
}`;

const SKY = /* glsl */`
precision highp float; precision highp sampler3D; varying vec2 vUv; uniform sampler3D uN3; uniform sampler2D uNoise; const vec3 SUND = ${f3(SUN)};
${ATM}
float cloud(vec3 p, float lo, float hi, float cov, bool fine){
  float h = (p.y - lo)/(hi - lo); if(h < 0.0 || h > 1.0) return 0.0;
  float w = textureLod(uNoise, p.xz*0.000021 + 0.17, 0.0).r*0.7 + textureLod(uNoise, p.xz*0.000071 + 0.61, 0.0).g*0.3;
  float c = clamp((w - cov)*3.4, 0.0, 1.0); if(c <= 0.0) return 0.0;
  vec3 q = p*0.00016; float n = texture(uN3, q).g*0.65 + texture(uN3, q*2.7 + 0.3).g*0.35; float prof = smoothstep(0.0, 0.12, h)*smoothstep(1.0, 0.35 + 0.4*c, h);
  float d = c*prof - (1.0 - n)*0.78; if(fine && d > -0.1) d -= (1.0 - texture(uN3, q*9.0 + 0.1).r)*0.16; return clamp(d*2.6, 0.0, 1.0);
}
void main(){
  float az = (vUv.x - 0.5)*6.2831853, el = (vUv.y - 0.5)*3.1415927; vec3 d = vec3(sin(az)*cos(el), sin(el), cos(az)*cos(el));
  if(d.y < -0.02){ vec3 h = atmo(normalize(vec3(d.x, 0.015, d.z)), SUND); // 下半球只用于反射：霾中的城市
    float k = smoothstep(-0.02, -0.35, d.y); gl_FragColor = vec4(mix(h*0.55, vec3(0.035,0.036,0.048) + h*0.05, k), 1.0); return; }
  vec3 c = atmo(d, SUND); float Ts = 1.0;
  // 富士山：轮廓、雪线和一点侧光
  { float fa = -1.978; float da = az - fa; da -= 6.2831853*floor(da/6.2831853 + 0.5); float x = da/0.118; float ax = abs(x);
    float hgt = 0.066*pow(max(0.0, 1.0 - ax), 1.55)*step(ax, 1.0); hgt = min(hgt, 0.0615 + 0.0012*sin(x*90.0)); float rid = textureLod(uNoise, vec2(az*3.0, 0.3), 0.0).r*0.012 + textureLod(uNoise, vec2(az*13.0, 0.7), 0.0).g*0.006; rid *= 0.4 + 0.6*smoothstep(1.6, 0.4, abs(da));
    float m = max(hgt, rid); float s = smoothstep(m + 0.0006, m - 0.0006, d.y); float snow = step(rid, hgt)*smoothstep(0.034, 0.044, d.y + 0.011*(textureLod(uNoise, vec2(x*1.3, d.y*6.0), 0.0).g - 0.5));
    vec3 mt = mix(vec3(0.16,0.045,0.030), vec3(0.62,0.22,0.11), snow); float hz = exp(-max(d.y, 0.0)*26.0); c = mix(c, mix(mt, c*0.72, 0.30 + 0.45*hz), s); }
  // 体积云两层
  if(d.y > 0.008){ vec3 trs = vec3(1.0); float T = 1.0; vec3 L = vec3(0.0); vec3 o = vec3(0.0, RE + 60.0, 0.0);
    for(int k=0;k<2;k++){ float lo = k == 0 ? 1900.0 : 6200.0, hi = k == 0 ? 3600.0 : 6900.0, cov = k == 0 ? 0.475 : 0.43; float t0 = sph(o, d, RE + lo).y, t1 = sph(o, d, RE + hi).y; if(t0 > 90000.0) continue; const int NS = 72; float st = min(t1 - t0, 26000.0)/float(NS); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453); float mz = smoothstep(-0.25, 1.0, dot(d, SUND)); vec3 sunC = mix(vec3(1.0,0.17,0.075)*5.5, vec3(1.0,0.40,0.045)*9.0, mz*mz)*(k == 0 ? 1.0 : 0.85); float fade = exp(-t0/52000.0);
      vec3 amb = mix(atmo(normalize(vec3(d.x, 0.7, d.z)), SUND), atmo(normalize(vec3(d.x, 0.10, d.z)), SUND), 0.34)*mix(vec3(1.75,1.45,1.75), vec3(0.92,0.62,0.55), smoothstep(0.2, 0.95, dot(d, SUND))); float cl = 0.0; vec3 li = vec3(0.0); float mu = dot(d, SUND); float ph = 0.0796*(1.0-0.5776)/pow(1.5776 - 1.52*mu, 1.5)*0.55 + 0.060;
      for(int i=0;i<NS;i++){ float t = t0 + st*(float(i) + j); vec3 w = o + d*t; float y = length(w) - RE; vec3 p = vec3(w.x, y, w.z); float dn = cloud(p, lo, hi, cov, true); if(dn > 0.002){ float od = 0.0; for(int q=1;q<=5;q++){ vec3 s = p + SUND*float(q*q)*46.0; od += cloud(s, lo, hi, cov, false)*float(q)*92.0; } float sg = dn*0.0105; float be = exp(-od*0.0105)*0.86 + exp(-od*0.0016)*0.14; vec3 S = sunC*ph*be + amb*0.075*(0.45 + 0.55*(y - lo)/(hi - lo)); float a = exp(-sg*st); li += T*(1.0 - a)*S*1.0; T *= a; if(T < 0.01) break; } }
      L += li*fade*2.6 + 0.0; T = mix(1.0, T, fade); }
    c = c*T + L; Ts = T; }
  float star = step(0.99965, fract(sin(dot(floor(d.xz/(1.0+d.y)*900.0), vec2(12.9898,78.233)))*43758.5453)); c += star*smoothstep(0.45, 0.95, d.y)*0.05;
  gl_FragColor = vec4(max(c, 0.0), Ts);
}`;

export class Sky {
  constructor(renderer, scene) {
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); tri.frustumCulled = false; const S = new THREE.Scene(), C = new THREE.Camera(); S.add(tri);
    const run = (frag, u, rt) => { tri.material = new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: frag, uniforms: u, depthTest: false, depthWrite: false }); renderer.setRenderTarget(rt); renderer.render(S, C); renderer.setRenderTarget(null); tri.material.dispose(); };
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(4096, 2048, { ...o, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); run(SKY, { uN3: G.noise3, uNoise: G.noise }, this.rt);
    this.rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    // 地平线颜色条：给大气透视用
    this.hz = new THREE.WebGLRenderTarget(256, 1, { ...o, wrapS: THREE.RepeatWrapping });
    run(`varying vec2 vUv; uniform sampler2D t; void main(){ vec3 s = vec3(0.0); float w = 0.0; for(int i=-6;i<=6;i++) for(int j=0;j<4;j++){ float k = exp(-float(i*i)*0.05); s += min(textureLod(t, vec2(vUv.x + float(i)*0.008, 0.5 + 0.012 + float(j)*0.012), 3.0).rgb, vec3(6.0))*k; w += k; } s /= w; float l = dot(s, vec3(0.3,0.59,0.11)); gl_FragColor = vec4(mix(vec3(l), s, 1.02)*0.66, 1.0); }`, { t: { value: this.rt.texture } }, this.hz);
    G.horizon.value = this.hz.texture;
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromEquirectangular(this.rt.texture).texture; scene.environment = this.env; pm.dispose();
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: this.rt.texture }, uHorizon: G.horizon },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D t; uniform sampler2D uHorizon; const vec3 SUND = ${f3(SUN)}; void main(){ vec3 d = normalize(vD); vec2 uv = vec2(atan(d.x, d.z)*0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0))*0.31830989 + 0.5); vec2 ux = dFdx(uv), uy = dFdy(uv); ux.x -= floor(ux.x + 0.5); uy.x -= floor(uy.x + 0.5); vec4 tx = textureGrad(t, uv, ux, uy); vec3 c = tx.rgb;
        float s = dot(d, SUND); float disk = smoothstep(0.99968, 0.99976, s); c += vec3(34.0,25.0,12.0)*disk*mix(0.10, 1.0, tx.a*tx.a) + vec3(3.4,1.7,0.35)*pow(max(s,0.0), 1400.0)*(0.3 + tx.a);
        vec3 h = textureLod(uHorizon, vec2(uv.x, 0.5), 0.0).rgb; c = mix(c, h, smoothstep(0.012, -0.006, d.y)); gl_FragColor = vec4(c, 1.0); }` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
  }
}
