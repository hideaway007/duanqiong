// 启动时用体积光线步进渲染两套爆炸序列帧：0 翻滚火球，1 尘烟。
// 每帧保存来自右、左、上、下、正面五个方向的受光，再加密度和温度，运行时就能被夕阳和其他爆炸正确照亮。
import * as THREE from 'three';
import { G } from '../gfx/core.js';

export const GRID = 8, FRAMES = GRID * GRID;
const FRAG = /* glsl */`
precision highp float; precision highp sampler3D; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; in vec2 vUv; uniform sampler3D uN3; uniform float t, kind; uniform vec2 org; uniform float tile;
vec2 dens(vec3 p){
  float grow = 1.0 - pow(1.0 - t, 3.4); vec3 q = p; q.y -= mix(0.10, 0.04, kind)*t; float r = length(q*vec3(1.0, 1.06, 1.0)); if(r > 0.99) return vec2(0.0);
  vec3 s = vec3(0.0, -t*0.16, 0.31 + kind*0.4); float n = texture(uN3, q*0.36 + s).g, n2 = texture(uN3, q*0.95 + s*1.7 + 0.21).g, n3 = texture(uN3, q*2.4 + s*2.6).r, n4 = texture(uN3, q*4.9 - s*2.0).r;
  float R = mix(0.24, 0.66, grow); float sd = R*(0.52 + 0.72*n + 0.34*(n2 - 0.42)) - r + (n3 - 0.5)*mix(0.075, 0.13, kind) + (n4 - 0.5)*mix(0.035, 0.06, kind);
  float d = smoothstep(0.0, mix(0.075, 0.22, kind), sd); float er = smoothstep(0.34, 1.0, t)*1.06; d *= smoothstep(er - 0.24, er + 0.10, n2*0.42 + n3*0.36 + n4*0.22 + 0.14); d *= smoothstep(0.99, 0.80, r);
  float heat = 0.96 - t*1.45 + (0.50 - n2)*1.55 + (n3 - 0.5)*0.75 + (n4 - 0.5)*0.30 - r*0.22; return vec2(d*mix(1.0, 0.62, kind), clamp(heat, 0.0, 1.0)*(1.0 - kind)); }
float shade(vec3 p, vec3 l){ float o = 0.0; for(int i=1;i<=4;i++) o += dens(p + l*0.075*float(i)*(0.6 + 0.25*float(i))).x; return exp(-o*0.86); }
void main(){
  vec2 uv = (gl_FragCoord.xy - org)/tile*2.0 - 1.0; vec4 L = vec4(0.0); float F = 0.0, E = 0.0, T = 1.0, W = 0.0; const int N = 44; float st = 2.0/float(N); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453);
  for(int i=0;i<N;i++){ vec3 p = vec3(uv, 1.0 - (float(i) + j)*st); if(dot(p,p) > 1.0) continue; vec2 d = dens(p); if(d.x < 0.004) continue; float a = 1.0 - exp(-d.x*st*17.0); float w = T*a; L += w*vec4(shade(p, vec3(1,0,0)), shade(p, vec3(-1,0,0)), shade(p, vec3(0,1,0)), shade(p, vec3(0,-1,0))); F += w*shade(p, vec3(0,0,1)); E += w*d.y; W += w; T *= 1.0 - a; if(T < 0.01) break; }
  float k = 1.0/max(W, 1e-4); o0 = vec4(L.xyz*k, clamp(W, 0.0, 1.0)); o1 = vec4(L.w*k, F*k, E*k, 1.0); }`;

export class Flipbooks {
  constructor(renderer, tile = 224) {
    const S = tile * GRID; this.r = renderer; this.tile = tile; this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(S, S, { count: 2, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); this.i = 0; this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv = position.xy*0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG, uniforms: { uN3: G.noise3, t: { value: 0 }, kind: { value: 0 }, org: { value: new THREE.Vector2() }, tile: { value: tile } }, depthTest: false, depthWrite: false });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
  }
  // 分批烘焙，返回进度 0..1
  step(n = 8) { const r = this.r, ac = r.autoClear; r.autoClear = false; for (let k = 0; k < n && this.i < FRAMES * 2; k++, this.i++) { const f = this.i % FRAMES, rt = this.rt[(this.i / FRAMES) | 0], x = (f % GRID) * this.tile, y = Math.floor(f / GRID) * this.tile, u = this.m.uniforms; u.t.value = f / (FRAMES - 1); u.kind.value = (this.i / FRAMES) | 0; u.org.value.set(x, y); rt.viewport.set(x, y, this.tile, this.tile); rt.scissor.set(x, y, this.tile, this.tile); rt.scissorTest = true; r.setRenderTarget(rt); r.render(this.s, this.c); } r.setRenderTarget(null); r.autoClear = ac; if (this.i >= FRAMES * 2) for (const t of this.rt) { t.scissorTest = false; t.viewport.set(0, 0, t.width, t.height); } return this.i / (FRAMES * 2); }
}
