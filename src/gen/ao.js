// 用显卡算逐顶点的环境遮蔽：从几十个方向各拍一张深度图，看每个顶点被近处的东西挡住多少，累加后取平均。
import * as THREE from 'three';
const DIRS = 72, FAR = 1.5, T = 512, GRID = 4, W = 512;
// d：{ P 位置, N 法线, Q 第 4 位是分组, ix 下标 }，返回每个顶点的遮蔽 0～255
export async function gpuAO(r, d, near, groups, background = false) {
  const n = d.P.length / 3, H = Math.ceil(n / W), g = new THREE.BufferGeometry(), id = new Float32Array(n), gi = new Float32Array(n), lo = Array.from({ length: 16 }, () => [1e9, 1e9, 1e9]), hi = lo.map(() => [-1e9, -1e9, -1e9]), nor = new Float32Array(n * 3);
  if (groups > GRID * GRID) throw new Error('遮蔽分组太多'); for (let i = 0; i < n; i++) { id[i] = i; const q = gi[i] = d.Q[i * 4 + 3]; for (let k = 0; k < 3; k++) { const v = d.P[i * 3 + k]; if (v < lo[q][k]) lo[q][k] = v; if (v > hi[q][k]) hi[q][k] = v; nor[i * 3 + k] = d.N[i * 4 + k] / 127; } }
  const box = lo.map((a, q) => (a[0] > 1e8 ? new THREE.Vector4(0, 0, 0, 1) : new THREE.Vector4(...a.map((v, k) => (v + hi[q][k]) / 2), Math.hypot(...a.map((v, k) => (hi[q][k] - v) / 2)) * 1.01 + 0.02)));
  g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('nor', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aI', new THREE.BufferAttribute(id, 1)); g.setAttribute('aG', new THREE.BufferAttribute(gi, 1)); g.setIndex(new THREE.BufferAttribute(d.ix.subarray(0, near), 1)); const g2 = g.clone(); g2.setIndex(null);
  const u = { box: { value: box }, R: { value: new THREE.Matrix3() }, tD: { value: null } }, V = `uniform vec4 box[16]; uniform mat3 R; attribute vec3 nor; attribute float aI, aG; vec3 proj(vec3 p, out float s){ int k = int(aG + 0.5); vec4 b = box[k]; s = b.w; vec3 q = R*(p - b.xyz)/b.w; vec2 c = vec2(mod(aG, ${GRID}.0), floor(aG/${GRID}.0 + 0.001)); return vec3((c + 0.5 + q.xy*0.495)/${GRID}.0, q.z); }`;
  const depth = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `${V} varying float vZ; void main(){ float s; vec3 q = proj(position, s); vZ = q.z; gl_Position = vec4(q.xy*2.0 - 1.0, -q.z, 1.0); }`, fragmentShader: 'varying float vZ; void main(){ gl_FragColor = vec4(vZ, 0.0, 0.0, 1.0); }' });
  const sum = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, premultipliedAlpha: true, vertexShader: `${V} uniform sampler2D tD; varying vec2 vO; void main(){ vec3 n = normalize(nor); float s, c = max(0.0, (R*n).z), o = 0.0; vec3 q = proj(position + n*0.03, s); for(int i=0;i<4;i++){ vec2 e = (vec2(i & 1, i >> 1) - 0.5)*${(1.2 / (T * GRID)).toFixed(7)}; float t = (textureLod(tD, q.xy + e, 0.0).r - q.z)*s - 0.035; o += t > 0.0 ? 0.30 + 0.70*pow(max(0.0, 1.0 - t/${FAR.toFixed(1)}), 0.8) : 0.0; } vO = vec2(o*0.25*c, c); gl_Position = vec4((mod(aI, ${W}.0) + 0.5)/${W}.0*2.0 - 1.0, (floor(aI/${W}.0) + 0.5)/${H}.0*2.0 - 1.0, 0.0, 1.0); gl_PointSize = 1.0; }`, fragmentShader: 'varying vec2 vO; void main(){ gl_FragColor = vec4(vO, 0.0, 1.0); }' });
  const nf = { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, type: THREE.FloatType }, A = new THREE.WebGLRenderTarget(T * GRID, T * GRID, nf), S = new THREE.WebGLRenderTarget(W, H, { ...nf, type: THREE.HalfFloatType, depthBuffer: false }), m = new THREE.Mesh(g, depth), p = new THREE.Points(g2, sum), s1 = new THREE.Scene(), s2 = new THREE.Scene(), cam = new THREE.Camera(); m.frustumCulled = p.frustumCulled = false; s1.add(m); s2.add(p); u.tD.value = A.texture; const ac = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.autoClear = false;
  for (let i = 0; i < DIRS; i++) {
    // 后台装配保留全部 72 个方向。分帧执行，交还渲染器时恢复原来的状态。
    if (background && i && i % 6 === 0) {
      r.setRenderTarget(null); r.autoClear = ac; r.setClearColor(cc, ca);
      await new Promise(requestAnimationFrame);
      r.autoClear = false;
    }
    const z = 1 - (2 * i + 1) / DIRS, a = i * 2.399963, q = Math.sqrt(1 - z * z), D = new THREE.Vector3(q * Math.cos(a), z, q * Math.sin(a)), X = new THREE.Vector3(Math.abs(D.y) < 0.9 ? 0 : 1, Math.abs(D.y) < 0.9 ? 1 : 0, 0).cross(D).normalize(), Y = D.clone().cross(X); u.R.value.set(X.x, X.y, X.z, Y.x, Y.y, Y.z, D.x, D.y, D.z); r.setRenderTarget(A); r.setClearColor(new THREE.Color(-9, 0, 0), 1); r.clear(); r.render(s1, cam); r.setRenderTarget(S); if (!i) { r.setClearColor(0, 0); r.clear(); } r.render(s2, cam); }
  const buf = new Uint16Array(W * H * 4), out = new Uint8Array(n), f = THREE.DataUtils.fromHalfFloat; r.readRenderTargetPixels(S, 0, 0, W, H, buf); r.setRenderTarget(null); r.autoClear = ac; r.setClearColor(cc, ca); for (let i = 0; i < n; i++) { const c = f(buf[i * 4 + 1]); out[i] = c > 0 ? Math.round(255 * Math.max(0, Math.min(1, 1 - f(buf[i * 4]) / c))) : 255; }
  for (const x of [A, S, g, g2, depth, sum]) x.dispose(); return out;
}
