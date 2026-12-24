// 地面与水面（一张大平面，按地图栅格区分）、受损贴图、远处的城市地毯。
import * as THREE from 'three';
import { pbr, G } from '../gfx/core.js';
import { LITE } from '../device.js';

// 焦痕 R、碎窗熄灯 G、裂纹 B、余热 A，覆盖整张地图
export class DamageMap {
  constructor(renderer, M) {
    this.r = renderer; this.M = M; this.rt = new THREE.WebGLRenderTarget(LITE ? 2048 : 4096, LITE ? 2048 : 4096, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.cap = 400; this.n = 0; this.wipe = true; this.hot = 0;
    G.dmg.value = this.rt.texture; G.dmgR.value.set(0.5 / M.X, 0.5 / M.Z, 0.5, 0.5); const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2)); this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = 0; this.g = g;
    const m = new THREE.ShaderMaterial({ uniforms: { uNoise: G.noise, h: { value: new THREE.Vector2(1 / M.X, 1 / M.Z) } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 aA, aB; uniform vec2 h; varying vec2 vP, vW; varying vec4 vB; void main(){ vP = position.xy*1.35; vB = aB; vW = aA.xy + vP*aA.z; gl_Position = vec4(vW*h, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vP, vW; varying vec4 vB; uniform sampler2D uNoise; void main(){ float n = texture2D(uNoise, vW*0.011).r - 0.5, n2 = texture2D(uNoise, vW*0.043).g - 0.5; float r = length(vP) + n*0.5 + n2*0.25; float s = smoothstep(1.0, 0.30, r); if(s <= 0.0) discard; gl_FragColor = vec4(s*vB.x, smoothstep(1.02, 0.80, length(vP) + n*0.2)*vB.y, s*vB.z, smoothstep(0.75, 0.15, r)*vB.w); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.mesh); this.cam = new THREE.Camera();
    this.fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0,0.0,0.0,0.94); }' })); this.fade.frustumCulled = false; this.fs = new THREE.Scene(); this.fs.add(this.fade); this.t = 0;
  }
  stamp(x, z, r, scorch = 0.8, glass = 0, crack = 0, heat = 0) { if (this.n >= this.cap) return; this.a.setXYZW(this.n, x, z, r, 0); this.b.setXYZW(this.n, scorch, glass, crack, heat); this.n++; if (heat > 0) this.hot = 14; }
  clear() { this.wipe = true; this.n = 0; }
  flush(dt = 0) {
    this.t += dt; this.hot -= dt; const cool = this.hot > 0 && this.t > 0.2; if (!this.n && !this.wipe && !cool) return; const ac = this.r.autoClear; this.r.autoClear = false; this.r.setRenderTarget(this.rt); if (this.wipe) { this.r.setClearColor(0, 0); this.r.clear(true, false, false); this.wipe = false; } if (cool) { this.t = 0; this.r.render(this.fs, this.cam); }
    if (this.n) { this.a.needsUpdate = this.b.needsUpdate = true; this.g.instanceCount = this.n; this.r.render(this.sc, this.cam); } this.r.setRenderTarget(null); this.r.autoClear = ac; this.n = 0;
  }
}
export const DMG_GLSL = /* glsl */`
void scorch(inout vec3 c, inout float r, vec2 w){ vec4 d = texture2D(uDmg, w*uDmgR.xy + uDmgR.zw); float n = texture2D(uNoise, w*0.05).g; float s = smoothstep(0.10, 0.55, d.r + (n - 0.5)*0.4); c = mix(c, vec3(0.012,0.011,0.010), s*0.85); r = mix(r, 0.97, s); float k = (1.0 - smoothstep(0.015, 0.09, texture2D(uNoise, w*0.012).b) + (1.0 - smoothstep(0.015, 0.08, texture2D(uNoise, w*0.037 + 0.3).b))*0.7)*smoothstep(0.1, 0.4, d.b); c = mix(c, vec3(0.006), clamp(k, 0.0, 1.0)); mE += vec3(5.5,1.35,0.20)*d.a*d.a*(clamp(k, 0.0, 1.0)*1.6 + smoothstep(0.60, 0.80, texture2D(uNoise, w*0.024 + 0.1).r + d.a*0.12)); }`;

export function makeGround(scene, M) {
  const W = M.RW, H = M.RH, d = new Uint8Array(W * H * 2); for (let i = 0; i < W * H; i++) { d[i * 2] = M.wat[i]; d[i * 2 + 1] = M.grn[i]; } const t = new THREE.DataTexture(d, W, H, THREE.RGFormat); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true;
  const f = new THREE.DataTexture(M.far, M.FX, M.FX, THREE.RedFormat); f.minFilter = f.magFilter = THREE.LinearFilter; f.needsUpdate = true;
  const m = pbr({ key: 'ground', uniforms: { uMap: { value: t }, uFar: { value: f } }, fragPars: /* glsl */`uniform sampler2D uMap, uFar; ${DMG_GLSL}`,
    fragColor: /* glsl */`{
      vec2 w = vWP.xz; float dist = length(vWP - cameraPosition); float px = clamp(max(fwidth(w.x), fwidth(w.y)), 0.0, 400.0); bool in0 = abs(w.x) < ${M.X.toFixed(1)} && abs(w.y) < ${M.Z.toFixed(1)}; vec2 mk = in0 ? texture2D(uMap, vec2(w.x/${(2 * M.HX).toFixed(2)} + 0.5, w.y/${(2 * M.HZ).toFixed(2)} + 0.5)).rg : vec2(texture2D(uFar, w/${(2 * M.FH).toFixed(1)} + 0.5).r, 0.0);
      if(mk.r > 0.5) discard; const float water = 0.0; float n = texture2D(uNoise, w*0.0061).r, n2 = texture2D(uNoise, w*0.057).g, n3 = texture2D(uNoise, w*0.31).r;
      vec3 c = mix(vec3(0.105,0.103,0.10), vec3(0.19,0.18,0.17), step(0.5, texture2D(uNoise, w*0.0173).a*0.6 + n2*0.4))*(0.72 + 0.4*n)*(0.8 + 0.4*n3); vec2 tl = abs(fract(w/2.4) - 0.5); c *= 1.0 - 0.22*smoothstep(0.47, 0.49, max(tl.x, tl.y))*(1.0 - smoothstep(0.05, 0.25, px)); mR = 0.88 - 0.22*n;
      vec3 g = mix(vec3(0.020,0.032,0.011), vec3(0.050,0.060,0.022), n2*0.7 + n3*0.3)*(0.6 + 0.7*n)*mix(vec3(1.0), vec3(1.9,2.3,1.7), uDay); float gr = smoothstep(0.35, 0.62, mk.g + (n2 - 0.5)*0.2); c = mix(c, g, gr); mR = mix(mR, 0.97, gr);
      // 远处看不见的小楼，用屋顶色块和灯点代替
      float carpet = smoothstep(1400.0, 3600.0, dist)*(1.0 - gr); if(!in0) carpet = 1.0 - gr; vec2 q = w/17.0, id = floor(q); float h = h21(id); float aa = smoothstep(4.0, 26.0, px); c = mix(c, mix(vec3(0.05), vec3(0.34,0.32,0.30), h*h), carpet*(1.0 - aa)*step(max(abs(fract(q.x) - 0.5), abs(fract(q.y) - 0.5)), 0.40)); c = mix(c, vec3(0.13,0.125,0.12), carpet*aa); float lit = step(0.90, h21(id + 91.0))*smoothstep(0.35, 0.0, length(fract(q) - 0.5)); mE += (1.0 - uDay)*carpet*mix(lit*1.4, 0.035, aa)*mix(vec3(1.0,0.62,0.30), vec3(0.8,0.92,1.0), step(0.6, h));
      scorch(c, mR, w);
      float shore = smoothstep(0.30, 0.49, mk.r); c = mix(c, vec3(0.20,0.185,0.17)*(0.8 + 0.4*n2), shore*0.8*(1.0 - smoothstep(6.0, 20.0, px))); mR = mix(mR, 0.6, shore);
      diffuseColor.rgb = c; mAO = mix(0.42, 1.0, max(water, max(gr, smoothstep(2500.0, 6000.0, dist)))); }` });
  const g = new THREE.PlaneGeometry(70000, 70000, 1, 1); g.rotateX(-Math.PI / 2); const s = new THREE.Mesh(g, m); s.receiveShadow = true; s.frustumCulled = false; s.renderOrder = -1; scene.add(s); s.userData.maps = { t, f }; return s;
}
